/**
 * Reading kitobi suratlarini (bir martalik) ilovaga yuklash — ilovadagi bilan bir xil jarayon:
 * burilishni aniqlash → 1600px → Firestore'ga saqlash → OCR (faqat shu matn) → rasm chegaralari → mashqlar.
 *
 *   npm run reading                     # data/reading-map.json dagi hamma matnlar (tayyorlari o'tkaziladi)
 *   npm run reading -- --only 2,3       # faqat shu lessonlar
 *   npm run reading -- --force          # tayyorlarini ham qayta ishlash
 */
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { Schema } from 'firebase/ai'
import { Bytes, doc, getDoc, serverTimestamp, setDoc, writeBatch, collection } from 'firebase/firestore'
import { aiJson, db, imagePart, signIn, FAST, SMART } from './lib/firebase-node.ts'

const require = createRequire(import.meta.url)
const sharp = require('sharp') as typeof import('sharp')

const args = process.argv.slice(2)
const flag = (n: string) => args.includes(`--${n}`)
const opt = (n: string) => {
  const i = args.indexOf(`--${n}`)
  return i >= 0 ? args[i + 1] : undefined
}

interface MapEntry {
  lesson: number
  index: number
  title: string
  photos: string[]
  note?: string
}
const map = JSON.parse(readFileSync('data/reading-map.json', 'utf8')) as { folder: string; passages: MapEntry[]; rotations?: Record<string, number> }
const only = opt('only')?.split(',').map(Number)
const pad = (n: number, l = 2) => String(n).padStart(l, '0')
const readingId = (l: number, i: number) => `L${pad(l)}-${i}`

// ---------- Rasm ----------
const rotSchema = Schema.object({ properties: { rotation: Schema.enumString({ enum: ['0', '90', '180', '270'] }) } })

async function detectRotation(jpg: Buffer): Promise<number> {
  const small = await sharp(jpg).resize(640, 640, { fit: 'inside' }).jpeg({ quality: 70 }).toBuffer()
  const { data } = await aiJson<{ rotation: string }>({
    schema: rotSchema,
    model: FAST,
    temperature: 0,
    system:
      'You look at a photo of a printed book page. Decide how many degrees the image must be rotated CLOCKWISE so that the main printed text reads normally (horizontal lines, top to bottom, not upside down). Ignore faint mirrored text showing through from the back side of the paper.',
    parts: [imagePart(small, 'image/jpeg'), 'Answer with rotation: 0, 90, 180 or 270.'],
  })
  return Number(data.rotation) || 0
}

const pageCache = new Map<string, { jpg: Buffer; width: number; height: number; rotation: number }>()
async function preparePhoto(file: string) {
  if (pageCache.has(file)) return pageCache.get(file)!
  const raw = readFileSync(`${map.folder}/${file}`)
  const base = await sharp(raw).rotate().resize(1600, 1600, { fit: 'inside' }).jpeg({ quality: 85 }).toBuffer()
  // Xaritada qo'lda tasdiqlangan burilish bo'lsa — o'sha, bo'lmasa AI aniqlaydi
  const rotation = map.rotations?.[file] ?? (await detectRotation(base))
  const jpg = rotation ? await sharp(base).rotate(rotation).jpeg({ quality: 85 }).toBuffer() : base
  const meta = await sharp(jpg).metadata()
  const out = { jpg, width: meta.width!, height: meta.height!, rotation }
  pageCache.set(file, out)
  return out
}

/** Ilovadagi files.ts bilan bir xil format: users/me/files + users/me/fileChunks (~900 KB bo'laklar) */
async function uploadJpg(jpg: Buffer, name: string): Promise<string> {
  const id = doc(collection(db, 'users/me/files')).id
  const CHUNK = 900 * 1024
  const chunks = Math.max(1, Math.ceil(jpg.length / CHUNK))
  await setDoc(doc(db, 'users/me/files', id), {
    name,
    type: 'image/jpeg',
    size: jpg.length,
    category: 'reading',
    backend: 'firestore',
    chunks,
    status: 'uploading',
    createdAt: serverTimestamp(),
  })
  const b = writeBatch(db)
  for (let i = 0; i < chunks; i++)
    b.set(doc(db, 'users/me/fileChunks', `${id}_${i}`), { fileId: id, index: i, data: Bytes.fromUint8Array(new Uint8Array(jpg.subarray(i * CHUNK, (i + 1) * CHUNK))) })
  b.update(doc(db, 'users/me/files', id), { status: 'ready' })
  await b.commit()
  return id
}

// ---------- OCR ----------
const EXERCISE_RULES = `Mashq qoidalari:
- kind="gap": prompt ichida "_____" bo'sh joy(lar); answer — o'sha joyga yoziladigan so'z/ibora. Bir nechta bo'sh joy bo'lsa answer qismlari "|" bilan ajratiladi. Kerak bo'lsa wordBank ber.
- kind="choice": HAR BIR item'da printed options (a/b/c variantlar matni, harfsiz), answer — options dan biri (aynan bir xil matn).
- kind="truefalse": answer faqat "True" yoki "False".
- kind="match": har item'da prompt (chap tomon) va answer (o'ng tomon).
- kind="short": prompt — savol, answer — qisqa namunaviy javob.
- explanation: o'zbekcha 1 qisqa izoh (nega shunday — matndan dalil).
- instruction: o'zbekcha, qisqa.`

const exerciseItem = Schema.object({
  properties: {
    prompt: Schema.string(),
    options: Schema.array({ items: Schema.string() }),
    answer: Schema.string(),
    alternatives: Schema.array({ items: Schema.string() }),
    explanation: Schema.string(),
  },
  optionalProperties: ['options', 'alternatives', 'explanation'],
})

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
          hidden: Schema.boolean(),
        },
        optionalProperties: ['page', 'hidden'],
      }),
    }),
    exercises: Schema.array({
      items: Schema.object({
        properties: {
          kind: Schema.enumString({ enum: ['gap', 'choice', 'truefalse', 'match', 'short', 'correct'] }),
          title: Schema.string(),
          instruction: Schema.string(),
          wordBank: Schema.array({ items: Schema.string() }),
          items: Schema.array({ items: exerciseItem }),
        },
        optionalProperties: ['title', 'wordBank'],
      }),
    }),
  },
  optionalProperties: ['subtitle', 'exercises'],
})

const OCR_SYSTEM = `You convert photos of printed English textbook pages into clean structured text for a language learner.
Rules:
- The photos may ALSO contain the end of the PREVIOUS text or the beginning of the NEXT text. Return ONLY the text titled as requested (and its own "Comprehension Exercises"). Ignore everything that belongs to other texts.
- IGNORE faint, mirrored or upside-down text that shows through from the back of the paper, cut-off columns of a neighbouring page at the image edges, fingers and background.
- Keep the original wording exactly (fix only obvious OCR errors). Keep italic words as *italic* and bold words as **bold**.
- Section markers like Roman numerals (I, II, III) or small headings (e.g. "Origin", "Styles", "Siesta, Spain") become blocks of type "heading".
- Each paragraph is one "paragraph" block. Join a paragraph that continues on the next page.
- Every colour photo/illustration inside the text becomes a "figure" block placed where it appears: "page" = 0-based index of the image (in the order given) where the picture is, "text" = its caption if printed (do not repeat the caption as a paragraph).
- Quiz-style texts ("Guess where?"): the paragraph that asks the question stays visible; the answer part that follows (the figure with the place caption AND the explanatory paragraphs until the next section) gets "hidden": true — including the figure block.
- "exercises": convert ALL printed exercises of THIS text (Vocabulary Questions, Collocation Questions, Wh Questions, Evaluating Statements, True or False?) — every numbered question, none skipped. Group them as printed (one exercise per printed group). For multiple-choice questions use kind "choice" with the printed options. "Evaluating Statements" ("which statement is true/false?") → kind "choice" with the printed statements as options. "True or False?" → kind "truefalse". Give the correct answer based on the text.
- "title": main title of the text; "subtitle": second title line if any.`

const detectSchema = Schema.object({
  properties: {
    figures: Schema.array({ items: Schema.object({ properties: { box_2d: Schema.array({ items: Schema.integer() }), label: Schema.string() } }) }),
  },
})

async function detectFigures(jpg: Buffer): Promise<number[][]> {
  try {
    const { data } = await aiJson<{ figures: Array<{ box_2d: number[] }> }>({
      schema: detectSchema,
      model: FAST,
      temperature: 0,
      parts: [
        imagePart(jpg, 'image/jpeg'),
        'Detect every colour photograph / illustration printed on this book page (ignore text, ignore faint images showing through from the back of the paper, ignore the neighbouring page). Return box_2d as [ymin, xmin, ymax, xmax] normalised to 0-1000, and a short label.',
      ],
    })
    return (data.figures ?? [])
      .map((f) => (f.box_2d ?? []).map(Number))
      .filter((b) => b.length === 4 && b[2] - b[0] > 30 && b[3] - b[1] > 30)
      .map((b) => b.map((v) => Math.min(1000, Math.max(0, v))))
      .sort((a, b) => a[0] - b[0] || a[1] - b[1])
  } catch {
    return []
  }
}

interface Block {
  type: string
  text: string
  page?: number
  box?: number[]
  hidden?: boolean
}

/** Rasm bloklariga chegaralarni sahifama-sahifa biriktirish (qo'shni matnning rasmlari olinmasligi uchun) */
function attachFigures(blocks: Block[], detected: number[][][]) {
  const used = detected.map(() => new Set<number>())
  const figs = blocks.filter((b) => b.type === 'figure')
  // Har sahifada nechta rasm shu matnga tegishli — shuncha rasm, matn joylashuviga ko'ra
  for (const f of figs) {
    if (f.page === undefined || !detected[f.page]) continue
    const boxes = detected[f.page]
    const k = boxes.findIndex((_, i) => !used[f.page!].has(i))
    if (k < 0) continue
    used[f.page].add(k)
    f.box = boxes[k]
  }
  blocks.forEach((b, i) => {
    if (b.type !== 'figure' || b.hidden) return
    const next = blocks.slice(i + 1).find((x) => x.type !== 'figure')
    if (next?.hidden && next.type !== 'heading') b.hidden = true
  })
}

function normalizeChoice(items: Array<{ prompt: string; options?: string[]; answer: string }>) {
  return items.map((it) => {
    const opts = [...new Set((it.options ?? []).map((o) => o.replace(/^[a-dA-D][.)]\s*/, '').trim()).filter(Boolean))]
    const ans = it.answer.replace(/^[a-dA-D][.)]\s*/, '').trim()
    if (!opts.some((o) => o.toLowerCase() === ans.toLowerCase())) opts.push(ans)
    return { ...it, options: opts, answer: opts.find((o) => o.toLowerCase() === ans.toLowerCase()) ?? ans }
  })
}

// ---------- OCR (RECITATION filtri uchun zaxira yo'llar bilan) ----------
type OcrResult = {
  title: string
  subtitle?: string
  blocks: Block[]
  exercises?: Array<{ kind: string; title?: string; instruction: string; wordBank?: string[]; items: Array<{ prompt: string; options?: string[]; answer: string }> }>
}
const isRecitation = (e: unknown) => /RECITATION/i.test(e instanceof Error ? e.message : String(e))

async function ocrPassage(p: MapEntry, prepared: Array<{ jpg: Buffer }>): Promise<{ data: OcrResult; model: string }> {
  const ask = (imgs: Array<{ jpg: Buffer }>, model: string, extra = '', temperature = 0.1) =>
    aiJson<OcrResult>({
      schema: ocrSchema,
      model,
      temperature,
      system: `${OCR_SYSTEM}\n\nExercise format:\n${EXERCISE_RULES}`,
      parts: [
        ...imgs.map((x) => imagePart(x.jpg, 'image/jpeg')),
        `There are ${imgs.length} page image(s), in reading order. Return ONLY the text titled "${p.title}" (Lesson ${p.lesson})${p.note ? `. Note: ${p.note}` : ''}.${extra}`,
      ],
    })
  // 1) hammasi birga (asosiy model), 2) boshqa model, 3) sahifama-sahifa
  for (const [model, t] of [
    [SMART, 0.1],
    [FAST, 0.3],
  ] as const) {
    try {
      return await ask(prepared, model, '', t)
    } catch (e) {
      if (!isRecitation(e)) throw e
      console.log(`  L${p.lesson}: RECITATION (${model}) — boshqa yo'l bilan urinilmoqda`)
    }
  }
  const merged: OcrResult = { title: p.title, blocks: [], exercises: [] }
  let model = FAST
  for (let i = 0; i < prepared.length; i++) {
    const extra = ` This is page ${i + 1} of ${prepared.length} of this text — return only what is on THIS page (it may start or end mid-paragraph; keep text exactly as printed).`
    let r: { data: OcrResult; model: string } | null = null
    for (const m of [FAST, SMART])
      try {
        r = await ask([prepared[i]], m, extra, 0.2)
        break
      } catch (e) {
        if (!isRecitation(e)) throw e
      }
    if (!r) {
      console.log(`  L${p.lesson}: ${i + 1}-sahifa o'qilmadi (RECITATION) — keyin ilovada qo'lda to'ldirish kerak`)
      merged.blocks.push({ type: 'note', text: `(${i + 1}-sahifa matni avtomatik o'qilmadi — asl rasmga qarang yoki «Tuzatish» orqali kiriting)` })
      continue
    }
    model = r.model
    if (i === 0) {
      merged.title = r.data.title || p.title
      merged.subtitle = r.data.subtitle
    }
    // Sahifa ichidagi rasm indekslarini umumiy indeksga o'tkazamiz
    const bl = (r.data.blocks ?? []).map((b) => ({ ...b, page: b.type === 'figure' ? i : b.page }))
    // Sahifa chegarasida bo'lingan paragrafni birlashtirish
    const last = merged.blocks[merged.blocks.length - 1]
    if (last?.type === 'paragraph' && bl[0]?.type === 'paragraph' && !/[.!?"”]$/.test(last.text.trim())) {
      last.text = `${last.text.trim()} ${bl.shift()!.text.trim()}`
    }
    merged.blocks.push(...bl)
    merged.exercises!.push(...(r.data.exercises ?? []))
  }
  return { data: merged, model: `${model} (sahifama-sahifa)` }
}

/** Internet uzilib qolsa — kutib qayta urinish */
async function withNet<T>(fn: () => Promise<T>, label: string): Promise<T> {
  for (let k = 0; ; k++) {
    try {
      return await fn()
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e)
      if (k < 8 && /offline|unavailable|fetch failed|ECONNRESET|ETIMEDOUT|ENOTFOUND|network/i.test(m)) {
        console.log(`  ${label}: internet yo'q, ${15 * (k + 1)}s kutilmoqda…`)
        await new Promise((r) => setTimeout(r, 15000 * (k + 1)))
        continue
      }
      throw e
    }
  }
}

// ---------- Asosiy ----------
await signIn()
for (const p of map.passages) {
  if (only && !only.includes(p.lesson)) continue
  const ref = doc(db, 'users/me/readings', readingId(p.lesson, p.index))
  const existing = await withNet(() => getDoc(ref), `L${p.lesson}`)
  const ex = existing.exists() ? existing.data() : null
  if (ex?.content && !flag('force') && (ex.pages?.length ?? 0) >= p.photos.length) {
    console.log(`= L${p.lesson} "${p.title}" — tayyor, o'tkazildi`)
    continue
  }
  const t0 = Date.now()
  try {
    const prepared = []
    for (const f of p.photos) prepared.push(await preparePhoto(f))
    console.log(`  L${p.lesson}: burilishlar ${prepared.map((x) => x.rotation).join(',')}`)

    // data/reading-manual/Lxx-i.json bo'lsa — matn qo'lda tayyorlangan (OCR o'rniga shu ishlatiladi)
    const manualPath = `data/reading-manual/${readingId(p.lesson, p.index)}.json`
    const manual = existsSync(manualPath) ? (JSON.parse(readFileSync(manualPath, 'utf8')) as OcrResult) : null
    const [ocr, detected] = await withNet(
      () =>
        Promise.all([
          manual ? Promise.resolve({ data: manual, model: "qo'lda (Claude)" }) : ocrPassage(p, prepared),
          Promise.all(prepared.map((x) => detectFigures(x.jpg))),
        ]),
      `L${p.lesson} OCR`,
    )

    const EXERCISE_HEADINGS = /^(comprehension exercises|vocabulary questions|collocation questions|wh questions|evaluating statements|true or false\??)$/i
    const blocks: Block[] = (ocr.data.blocks ?? [])
      .filter((b) => b.text?.trim() || b.type === 'figure')
      .filter((b) => !(b.type === 'heading' && EXERCISE_HEADINGS.test(b.text.trim())))
      .map((b) => ({ type: b.type, text: (b.text ?? '').trim(), ...(b.hidden ? { hidden: true } : {}), ...(Number.isInteger(b.page) ? { page: b.page } : {}) }))
    attachFigures(blocks, detected)
    for (const b of blocks) if (b.type === 'figure' && !b.box) delete b.page

    const exercises = (ocr.data.exercises ?? [])
      .map((e) => ({
        ...e,
        items: (e.kind === 'choice' ? normalizeChoice(e.items ?? []) : (e.items ?? [])).filter((i) => i.prompt?.trim() && i.answer?.trim()),
        aiAnswers: true,
        origin: 'page',
      }))
      .filter((e) => e.items.length)
    const aiOnes = (ex?.exercises?.exercises ?? []).filter((e: { origin?: string }) => e.origin === 'ai')

    // Eski sahifa rasmlari (qayta ishlashda) — yangi yuklanganidan keyin o'chiriladi
    const pages = []
    for (const [i, x] of prepared.entries())
      pages.push({ fileId: await withNet(() => uploadJpg(x.jpg, `${readingId(p.lesson, p.index)}-p${i + 1}.jpg`), `L${p.lesson} yuklash`), width: x.width, height: x.height })

    await withNet(() => setDoc(ref, {
      lesson: p.lesson,
      index: p.index,
      title: p.title,
      pages,
      content: JSON.parse(JSON.stringify({ title: ocr.data.title?.trim() || p.title, subtitle: ocr.data.subtitle?.trim() || undefined, blocks })),
      exercises: exercises.length || aiOnes.length ? JSON.parse(JSON.stringify({ exercises: [...exercises, ...aiOnes], createdAt: Date.now() })) : null,
      exercisesSource: exercises.length ? 'page' : aiOnes.length ? 'ai' : null,
      updatedAt: serverTimestamp(),
    }), `L${p.lesson} saqlash`)
    if (ex?.pages?.length) {
      const b = writeBatch(db)
      for (const old of ex.pages as Array<{ fileId: string }>) {
        const m = await getDoc(doc(db, 'users/me/files', old.fileId))
        const n = (m.data()?.chunks as number) ?? 1
        for (let k = 0; k < n; k++) b.delete(doc(db, 'users/me/fileChunks', `${old.fileId}_${k}`))
        b.delete(doc(db, 'users/me/files', old.fileId))
      }
      await b.commit()
    }
    const figs = blocks.filter((b) => b.type === 'figure')
    console.log(
      `✓ L${p.lesson} "${p.title}": ${blocks.length} blok, ${figs.length} rasm (${figs.filter((f) => f.box).length} qirqilgan), ${exercises.length} mashq / ${exercises.reduce((s, e) => s + e.items.length, 0)} savol (${((Date.now() - t0) / 1000).toFixed(0)}s, ${ocr.model})`,
    )
  } catch (e) {
    console.log(`✗ L${p.lesson} "${p.title}": ${e instanceof Error ? e.message.slice(0, 200) : e}`)
  }
}
process.exit(0)
