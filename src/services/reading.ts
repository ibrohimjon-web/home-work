import { getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { Schema } from 'firebase/ai'
import { createCollectionStore } from '@/lib/collectionStore'
import { prepareImage, type PreparedImage } from '@/lib/image'
import { fileToPart, generateJson, AiUserError } from './ai'
import { deleteFile, getFileBlob, getFileMeta, uploadFile } from './files'
import { exerciseSchema, EXERCISE_RULES, generateExercisesParallel, normalizeExercises } from './exerciseGen'
import { normWord } from './definitions'
import { userDoc, pad } from './db'
import type { Exercise, ExerciseSet } from '@/types/exercise'

export interface ReadingPage {
  fileId: string
  width: number
  height: number
}

export type BlockType = 'heading' | 'paragraph' | 'figure' | 'note'

export interface ReadingBlock {
  type: BlockType
  /** Matn: *kursiv*, **qalin**. Figure uchun — rasm izohi */
  text: string
  /** Figure: qaysi sahifa (pages indeksi) va chegaralar [ymin, xmin, ymax, xmax] 0..1000 */
  page?: number
  box?: number[]
  /** "Guess where?" kabi matnlarda javob qismi — avval yashirin */
  hidden?: boolean
}

export interface ReadingContent {
  title: string
  subtitle?: string
  blocks: ReadingBlock[]
}

export interface ReadingDoc {
  id: string // "L01-1"
  lesson: number
  index: number // lessondagi tartib (1, 2, 3)
  title: string
  pages: ReadingPage[]
  content: ReadingContent | null
  exercises: ExerciseSet | null
  exercisesSource: 'page' | 'ai' | null
  updatedAt: number
}

export const readingId = (lesson: number, index: number) => `L${pad(lesson)}-${index}`

export const useReadings = createCollectionStore<ReadingDoc>('readings', (id, d) => ({
  id,
  lesson: d.lesson,
  index: d.index,
  title: d.title ?? '',
  pages: d.pages ?? [],
  content: d.content ?? null,
  exercises: d.exercises ?? null,
  exercisesSource: d.exercisesSource ?? null,
  updatedAt: d.updatedAt?.toMillis?.() ?? 0,
}))

async function ensureDoc(lesson: number, index: number, title: string) {
  const ref = userDoc('readings', readingId(lesson, index))
  const s = await getDoc(ref)
  if (!s.exists())
    await setDoc(ref, { lesson, index, title, pages: [], content: null, exercises: null, exercisesSource: null, updatedAt: serverTimestamp() })
  return ref
}

export async function saveReading(lesson: number, index: number, title: string, data: Partial<Omit<ReadingDoc, 'id' | 'updatedAt'>>) {
  const ref = await ensureDoc(lesson, index, title)
  // Firestore undefined qiymatni qabul qilmaydi
  const clean = JSON.parse(JSON.stringify(data))
  await updateDoc(ref, { ...clean, updatedAt: serverTimestamp() })
}

// ---------- Rasm: burilishni aniqlash ----------

const rotSchema = Schema.object({
  properties: {
    rotation: Schema.enumString({ enum: ['0', '90', '180', '270'] }),
  },
})

/**
 * Matn to'g'ri o'qilishi uchun rasmni soat mili bo'yicha necha gradusga burish kerak.
 * Kichik nusxa yuboriladi (tez va arzon).
 */
export async function detectRotation(img: Blob): Promise<0 | 90 | 180 | 270> {
  const small = await prepareImage(img, 640, 0, 0.7)
  const res = await generateJson<{ rotation: string }>({
    schema: rotSchema,
    tier: 'fast',
    temperature: 0,
    system:
      'You look at a photo of a printed book page. Decide how many degrees the image must be rotated CLOCKWISE so that the main printed text reads normally (horizontal lines, top to bottom, not upside down). Ignore faint mirrored text showing through from the back side of the paper.',
    prompt: [await fileToPart(small.blob), 'Answer with rotation: 0, 90, 180 or 270.'],
  })
  let r = Number(res.rotation)
  if (r !== 90 && r !== 180 && r !== 270) r = 0
  // AI 90° va 270° ni (va teskari sahifani) ba'zan adashtiradi — burilgan nusxani tekshirib olamiz
  try {
    const turned = r ? await prepareImage(small.blob, 640, r as 90 | 180 | 270, 0.7) : small
    const chk = await generateJson<{ upright: boolean }>({
      schema: uprightSchema,
      tier: 'fast',
      temperature: 0,
      system:
        'You look at a photo of a printed book page. Answer whether the main printed text is UPRIGHT (readable normally, lines horizontal, not upside down, not sideways). Ignore faint mirrored text showing through from the back of the paper.',
      prompt: [await fileToPart(turned.blob), 'Is the main text upright?'],
    })
    if (!chk.upright) r = (r + 180) % 360
  } catch {
    /* tekshirib bo'lmasa — birinchi javob qoladi */
  }
  return r as 0 | 90 | 180 | 270
}

const uprightSchema = Schema.object({ properties: { upright: Schema.boolean() } })

/** Rasmni tayyorlab (EXIF + AI burish + 1600px) saqlash */
export async function addPageImage(file: Blob, opts: { autoRotate: boolean; onStage?: (s: string) => void; onProgress?: (p: number) => void }): Promise<ReadingPage> {
  opts.onStage?.('Rasm tayyorlanmoqda…')
  let prepared: PreparedImage = await prepareImage(file, 1600)
  if (opts.autoRotate) {
    opts.onStage?.('AI burilishni aniqlamoqda…')
    try {
      const rot = await detectRotation(prepared.blob)
      if (rot) prepared = await prepareImage(file, 1600, rot)
    } catch {
      /* aniqlab bo'lmasa — o'zgarishsiz qoladi, foydalanuvchi qo'lda buradi */
    }
  }
  opts.onStage?.('Yuklanmoqda…')
  const stored = await uploadFile(prepared.blob, { name: 'reading-page.jpg', category: 'reading', onProgress: opts.onProgress })
  return { fileId: stored.id, width: prepared.width, height: prepared.height }
}

export async function replacePageImage(old: ReadingPage, blob: Blob, width: number, height: number): Promise<ReadingPage> {
  const stored = await uploadFile(blob, { name: 'reading-page.jpg', category: 'reading' })
  const meta = await getFileMeta(old.fileId)
  if (meta) await deleteFile(meta).catch(() => {})
  return { fileId: stored.id, width, height }
}

export async function removePageImage(p: ReadingPage) {
  const meta = await getFileMeta(p.fileId)
  if (meta) await deleteFile(meta)
}

export async function pageBlob(p: ReadingPage): Promise<Blob> {
  const meta = await getFileMeta(p.fileId)
  if (!meta) throw new Error('Rasm topilmadi')
  return getFileBlob(meta)
}

// ---------- OCR + tuzilma ----------

const ocrSchema = Schema.object({
  properties: {
    title: Schema.string(),
    subtitle: Schema.string(),
    blocks: Schema.array({
      items: Schema.object({
        properties: {
          type: Schema.enumString({ enum: ['heading', 'paragraph', 'figure', 'note'] }),
          text: Schema.string(),
          page: Schema.integer(),
          box: Schema.array({ items: Schema.integer() }),
          hidden: Schema.boolean(),
        },
        optionalProperties: ['page', 'box', 'hidden'],
      }),
    }),
    exercises: (exerciseSchema as unknown as { properties: { exercises: Schema } }).properties.exercises,
  },
  optionalProperties: ['subtitle', 'exercises'],
})

const OCR_SYSTEM = `You convert photos of printed English textbook pages into clean structured text for a language learner.
Rules:
- Read ONLY the main page. IGNORE faint, mirrored or upside-down text that shows through from the back of the paper. IGNORE cut-off columns of a neighbouring page at the image edges, fingers and background.
- Keep the original wording exactly (fix only obvious OCR errors). Keep italic words as *italic* and bold words as **bold**.
- Section markers like Roman numerals (I, II, III, IV) or small headings (e.g. "Origin", "Styles") become blocks of type "heading".
- Each paragraph is one "paragraph" block. Merge lines broken by page/line breaks; join a paragraph that continues on the next page.
- Every colour photo/illustration inside the text becomes a "figure" block placed where it appears: "page" = 0-based index of the image (in the order given) where the picture is, "text" = its caption (the caption must NOT be repeated as a paragraph).
- Quiz-style texts ("Guess where?", "Who am I?"): the paragraph that asks the question stays visible; the answer part that follows (the figure with the place/name caption AND the explanatory paragraphs until the next section) gets "hidden": true — including the figure block.
- Questions, tasks and exercises printed on the pages go to "exercises" (not to blocks). Give the correct answers; if you are not sure, give your best answer.
- "title": main title of the text; "subtitle": second title line if any.`

const detectSchema = Schema.object({
  properties: {
    figures: Schema.array({
      items: Schema.object({ properties: { box_2d: Schema.array({ items: Schema.integer() }), label: Schema.string() } }),
    }),
  },
})

/** Bitta sahifadagi rangli rasmlarni topish (box: [ymin, xmin, ymax, xmax] 0..1000) */
async function detectFigures(part: Awaited<ReturnType<typeof fileToPart>>): Promise<number[][]> {
  const r = await generateJson<{ figures: Array<{ box_2d: number[] }> }>({
    schema: detectSchema,
    tier: 'fast',
    temperature: 0,
    prompt: [
      part,
      'Detect every colour photograph / illustration printed on this book page (ignore text, ignore faint images showing through from the back of the paper, ignore the neighbouring page). Return box_2d as [ymin, xmin, ymax, xmax] normalised to 0-1000, and a short label.',
    ],
  })
  return (r.figures ?? [])
    .map((f) => (f.box_2d ?? []).map(Number))
    .filter((b) => b.length === 4 && b[2] - b[0] > 30 && b[3] - b[1] > 30)
    .map((b) => b.map((v) => Math.min(1000, Math.max(0, v))))
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
}

/**
 * Rasm bloklariga chegaralarni biriktirish: sahifalar tartibida, yuqoridan pastga.
 * Javob qismi (yashirin paragraflar) oldidagi rasm ham yashiriladi — uning izohi javobni oshkor qiladi.
 */
function attachFigures(blocks: ReadingBlock[], detected: number[][][]) {
  const found = detected.flatMap((boxes, page) => boxes.map((box) => ({ page, box })))
  const figs = blocks.filter((b) => b.type === 'figure')
  // Agar AI sahifani aytgan bo'lsa — avval shu sahifadagi rasmlardan tanlaymiz
  const used = new Set<number>()
  for (const f of figs) {
    let k = found.findIndex((x, i) => !used.has(i) && (f.page === undefined || x.page === f.page))
    if (k < 0) k = found.findIndex((_, i) => !used.has(i))
    if (k < 0) break
    used.add(k)
    f.page = found[k].page
    f.box = found[k].box
  }
  blocks.forEach((b, i) => {
    if (b.type !== 'figure' || b.hidden) return
    const next = blocks.slice(i + 1).find((x) => x.type !== 'figure')
    if (next?.hidden && next.type !== 'heading') b.hidden = true
  })
}

export async function ocrPages(pages: ReadingPage[], onStage?: (s: string) => void): Promise<{ content: ReadingContent; exercises: Exercise[] }> {
  if (!pages.length) throw new AiUserError('Avval sahifa rasmlarini yuklang')
  onStage?.('Rasmlar yuklanmoqda…')
  const parts = await Promise.all(pages.map(async (p) => fileToPart(await pageBlob(p))))
  onStage?.('AI matnni o‘qimoqda (1–3 daqiqa)…')
  // Rasmlar chegarasi alohida (aniqroq) so'rov bilan, matn bilan parallel aniqlanadi
  const detectedP = Promise.all(parts.map((p) => detectFigures(p).catch(() => [] as number[][])))
  const res = await generateJson<{ title: string; subtitle?: string; blocks: ReadingBlock[]; exercises?: Exercise[] }>({
    schema: ocrSchema,
    tier: 'smart',
    temperature: 0.1,
    timeoutMs: 240_000,
    system: `${OCR_SYSTEM}\n\nExercise format:\n${EXERCISE_RULES}`,
    prompt: [...parts, `There are ${pages.length} page image(s), in reading order. Return the full text.`],
  })
  const blocks = (res.blocks ?? [])
    .filter((b) => b.text?.trim() || b.type === 'figure')
    .map((b) => {
      const out: ReadingBlock = { type: b.type, text: (b.text ?? '').trim() }
      if (b.hidden) out.hidden = true
      if (b.type === 'figure') {
        const box = (b.box ?? []).map(Number)
        if (box.length === 4 && box[2] > box[0] && box[3] > box[1] && Number.isInteger(b.page) && b.page! >= 0 && b.page! < pages.length) {
          out.page = b.page
          out.box = box.map((v) => Math.min(1000, Math.max(0, v)))
        }
      }
      return out
    })
    .filter((b) => b.type !== 'figure' || b.box || b.text)
  onStage?.('Rasmlar joylashtirilmoqda…')
  attachFigures(blocks, await detectedP)
  if (!blocks.some((b) => b.type === 'paragraph')) throw new AiUserError("AI rasmdan matn topa olmadi. Rasm aniq va to'g'ri burilganini tekshiring.")
  const exercises = normalizeExercises({ exercises: res.exercises ?? [] }).map((e) => ({ ...e, aiAnswers: true, origin: 'page' as const }))
  return { content: { title: res.title?.trim() ?? '', subtitle: res.subtitle?.trim() || undefined, blocks }, exercises }
}

export function contentToPlain(c: ReadingContent) {
  return [c.title, c.subtitle, ...c.blocks.filter((b) => b.type !== 'figure').map((b) => b.text)].filter(Boolean).join('\n\n').replace(/\*+/g, '')
}

export async function generateReadingExercises(c: ReadingContent) {
  const text = contentToPlain(c)
  return generateExercisesParallel({
    context: `Mashq quyidagi reading matni asosida, B1 o'quvchi uchun.\n\nMATN:\n${text}`,
    tasks: [
      'kind="truefalse" — matnga asoslangan 6 ta tasdiq (taxminan yarmi False).',
      'kind="choice" — 5 ta tushunish (comprehension) savoli, har birida 4 ta variant.',
      'kind="short" — 3 ta qisqa javobli savol (javob 1-2 gap).',
      "kind=\"match\" — matndagi 6 ta qiyin so'z ↔ inglizcha qisqa ta'rif (B1).",
      "kind=\"gap\" — matndagi qiyin so'zlar bilan 5 ta YANGI gap, wordBank bilan.",
    ],
  })
}

// ---------- Ochiq savollarni AI baholashi ----------

const gradeSchema = Schema.object({
  properties: {
    results: Schema.array({
      items: Schema.object({ properties: { i: Schema.integer(), ok: Schema.boolean(), comment: Schema.string() } }),
    }),
  },
})

export async function gradeShortAnswers(context: string, items: Array<{ question: string; expected: string; answer: string }>) {
  const res = await generateJson<{ results: Array<{ i: number; ok: boolean; comment: string }> }>({
    schema: gradeSchema,
    tier: 'fast',
    temperature: 0.2,
    system:
      "Sen ingliz tili o'qituvchisisan. O'quvchining qisqa javoblarini matn asosida baholaysan. Ma'no to'g'ri bo'lsa ok=true (kichik grammatik xatolar uchun ok=true, lekin izohda tuzat). comment — o'zbekcha 1-2 gap: nima to'g'ri/noto'g'ri va to'g'riroq inglizcha variant.",
    prompt: `MATN:\n${context.slice(0, 8000)}\n\nJAVOBLAR:\n${JSON.stringify(items.map((x, i) => ({ i, ...x })))}`,
  })
  return items.map((_, i) => res.results?.find((r) => r.i === i) ?? { i, ok: false, comment: 'Baholab bo‘lmadi' })
}

// ---------- So'z tarjimasi (keshlanadi) ----------

export interface WordLookup {
  word: string
  lemma: string
  translation: string
  definition: string
  definitionTranslation: string
}

const lookupSchema = Schema.object({
  properties: {
    lemma: Schema.string(),
    translation: Schema.string(),
    definition: Schema.string(),
    definitionTranslation: Schema.string(),
  },
})

export async function lookupWord(word: string, sentence: string): Promise<WordLookup> {
  const id = encodeURIComponent(normWord(word)).replace(/\./g, '%2E').slice(0, 200) || '_'
  const ref = userDoc('wordLookups', id)
  const s = await getDoc(ref)
  if (s.exists()) return s.data() as WordLookup
  const r = await generateJson<Omit<WordLookup, 'word'>>({
    schema: lookupSchema,
    tier: 'fast',
    temperature: 0.2,
    system:
      "Sen lug'atsan. Berilgan inglizcha so'zning gapdagi ma'nosini ber: lemma (lug'at shakli, masalan 'ran' → 'run'), translation — o'zbekcha 1-4 so'z (lotin), definition — inglizcha qisqa B1 ta'rif, definitionTranslation — uning o'zbekcha tarjimasi.",
    prompt: `So'z: "${word}"\nGap: "${sentence}"`,
  })
  const out: WordLookup = { word, lemma: r.lemma || word, translation: r.translation, definition: r.definition, definitionTranslation: r.definitionTranslation }
  await setDoc(ref, { ...out, createdAt: serverTimestamp() })
  return out
}
