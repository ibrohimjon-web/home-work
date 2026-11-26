/**
 * Murphy "English Grammar in Use" (4th ed.) PDF → data/murphy/unit-XXX.json (+ sahifa PNG'lari) → Firestore.
 *
 * Ishga tushirish (loyiha papkasida):
 *   npm run murphy -- --pdf "C:\...\English Grammar in Use 4th edition- Raymond Murphy.pdf"
 *   npm run murphy -- --units 1-5          # faqat shu unitlar
 *   npm run murphy -- --all                 # 1–145 (default: lesson-plan.json dagi unitlar)
 *   npm run murphy -- --force               # tayyorlarini ham qayta ishlash
 *   npm run murphy -- --seed                # tayyor JSON'larni Firestore'ga yozish (AI chaqirmaydi)
 *   npm run murphy -- --check               # PDF'ni tekshirish: matn bormi, Key bormi
 *
 * Har unit alohida ishlanadi va natija darhol faylga yoziladi — skript to'xtab qolsa, qayta ishga
 * tushirilganda tayyor unitlar o'tkazib yuboriladi (AI'ga qayta so'rov ketmaydi).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const pdfjs = await import(pathToFileURL(require.resolve('pdfjs-dist/legacy/build/pdf.mjs')).href)

// ---------- Argumentlar ----------
const args = process.argv.slice(2)
const flag = (n: string) => args.includes(`--${n}`)
const opt = (n: string) => {
  const i = args.indexOf(`--${n}`)
  return i >= 0 ? args[i + 1] : undefined
}
const DEFAULT_PDF = 'C:/Users/Algoritm/OneDrive/Desktop/Papkalar/work-uchun-kerakliklar/English Grammar in Use 4th edition- Raymond Murphy.pdf'
const PDF_PATH = opt('pdf') ?? process.env.MURPHY_PDF ?? DEFAULT_PDF
const OUT = 'data/murphy'
const PAGES = join(OUT, 'pages')
mkdirSync(PAGES, { recursive: true })

/** Unit N: chap sahifa (tushuntirish) = PDF 11+2N, o'ng sahifa (mashqlar) = 12+2N; kitob sahifasi = PDF − 11 */
const leftPdfPage = (n: number) => 11 + 2 * n
const BOOK_OFFSET = 11

function parseRange(s: string): number[] {
  return s.split(',').flatMap((p) => {
    const [a, b] = p.split('-').map(Number)
    return b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a]
  })
}

function planUnits(): number[] {
  const plan = JSON.parse(readFileSync('data/lesson-plan.json', 'utf8')) as { lessons: Array<{ murphyUnits: number[] }> }
  return [...new Set(plan.lessons.flatMap((l) => l.murphyUnits))].filter((u) => u >= 1 && u <= 128).sort((a, b) => a - b)
}

// ---------- PDF ----------
const pdf = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(PDF_PATH)), verbosity: 0 }).promise

/** Sahifa matni satrlar bo'yicha. columns=3 — Key sahifalari uchun (3 ustun: ustunma-ustun o'qiladi) */
async function pageText(n: number, columns = 1): Promise<string> {
  const page = await pdf.getPage(n)
  const width = page.getViewport({ scale: 1 }).width
  const tc = await page.getTextContent()
  const cols: Array<Map<number, Array<{ x: number; s: string }>>> = Array.from({ length: columns }, () => new Map())
  for (const it of tc.items as Array<{ str: string; transform: number[] }>) {
    if (!it.str?.trim()) continue
    const x = it.transform[4]
    const c = Math.min(columns - 1, Math.floor((x / width) * columns * 1.0 + 0.08))
    const y = Math.round(it.transform[5] / 3) * 3
    const lines = cols[Math.max(0, c)]
    if (!lines.has(y)) lines.set(y, [])
    lines.get(y)!.push({ x, s: it.str })
  }
  return cols
    .map((lines) =>
      [...lines.entries()]
        .sort((a, b) => b[0] - a[0])
        .map(([, ws]) => ws.sort((a, b) => a.x - b.x).map((w) => w.s).join(' ').replace(/\s+/g, ' ').trim())
        .join('\n'),
    )
    .join('\n')
}

async function renderPng(n: number, width = 1200): Promise<Buffer> {
  const page = await pdf.getPage(n)
  const base = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: width / base.width })
  const cf = pdf.canvasFactory as { create: (w: number, h: number) => { canvas: { toBuffer: (t: string) => Buffer } } }
  const { canvas } = cf.create(Math.ceil(viewport.width), Math.ceil(viewport.height))
  await page.render({ canvas, viewport } as never).promise
  return canvas.toBuffer('image/png')
}

// ---------- Key to Exercises ----------
let keyText: string | null = null
async function loadKey(): Promise<string> {
  if (keyText !== null) return keyText
  const parts: string[] = []
  let started = false
  for (let n = 300; n <= pdf.numPages; n++) {
    const t = await pageText(n, 3)
    if (!started && /Key to Exercises/i.test(t) && !/Additional/i.test(t.slice(0, 60))) started = true
    if (started && /Key to Additional exercises/i.test(t.slice(0, 80))) break
    if (started) parts.push(t)
  }
  keyText = parts.join('\n')
  return keyText
}

/** Key ichidan N-unit javoblari: "N.1" dan keyingi unitning ".1" gacha */
async function keyFor(n: number): Promise<string> {
  const key = await loadKey()
  const re = (u: number) => new RegExp(`(?<![\\d.])${String(u).split('').join('\\s?')}\\s?\\.\\s?1(?![\\d])`)
  const start = key.search(re(n))
  if (start < 0) return ''
  let end = key.length
  for (let m = n + 1; m <= n + 4; m++) {
    const rest = key.slice(start + 3)
    const k = rest.search(re(m))
    if (k >= 0) {
      end = start + 3 + k
      break
    }
  }
  return key.slice(start, Math.min(end, start + 6000))
}

// ---------- --check ----------
if (flag('check')) {
  const t13 = await pageText(leftPdfPage(1))
  const key = await loadKey()
  console.log(`Sahifalar: ${pdf.numPages}`)
  console.log(`Matn qatlami: ${t13.length > 200 ? 'BOR (OCR qilingan skan, ba\'zi xatolar bo\'lishi mumkin)' : "YO'Q (faqat rasm)"}`)
  console.log(`Unit 1 sahifasi (${leftPdfPage(1)}): ${t13.slice(0, 80).replace(/\n/g, ' ')}…`)
  console.log(`Key to Exercises: ${key.length > 1000 ? `BOR (${key.length} belgi)` : "TOPILMADI"}`)
  console.log(`Unit 1 javoblari: ${(await keyFor(1)).slice(0, 120).replace(/\n/g, ' ')}…`)
  process.exit(0)
}

// ---------- AI tuzilma ----------
const fb = await import('./lib/firebase-node.ts')
const { Schema } = await import('firebase/ai')
const { doc, setDoc, writeBatch } = await import('firebase/firestore')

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

const unitSchema = Schema.object({
  properties: {
    title: Schema.string(),
    sections: Schema.array({
      items: Schema.object({ properties: { id: Schema.string(), title: Schema.string(), content: Schema.string() }, optionalProperties: ['title'] }),
    }),
    exercises: Schema.array({
      items: Schema.object({
        properties: {
          number: Schema.string(),
          kind: Schema.enumString({ enum: ['gap', 'choice', 'truefalse', 'match', 'short', 'correct'] }),
          instruction: Schema.string(),
          example: Schema.string(),
          wordBank: Schema.array({ items: Schema.string() }),
          answersFromKey: Schema.boolean(),
          items: Schema.array({ items: exerciseItem }),
        },
        optionalProperties: ['example', 'wordBank'],
      }),
    }),
  },
})

const SYSTEM = `You convert one unit of "English Grammar in Use" (Raymond Murphy, 4th edition) into clean structured JSON for an interactive learning app.
You get: image of the LEFT page (explanation), image of the RIGHT page (exercises), the noisy OCR text of both pages, and the noisy OCR text of this unit's answers from the "Key to Exercises".
Rules:
- Use the page IMAGES as the main source of truth; OCR text only helps with spelling. Do not invent content.
- "title": unit title as printed (without "Unit N").
- "sections": the lettered parts A, B, C, D… of the left page. "id" = the letter, "title" = its heading if any. "content" = Markdown:
  * keep explanations and ALL example sentences; example sentences as bullet lists ("- ..."),
  * reproduce tables/diagrams as Markdown tables (| col | col |) or short lists,
  * keep **bold** for key forms (e.g. **am/is/are + -ing**), dialogue bubbles as quoted lines,
  * describe pictures in one short italic line only if needed for meaning (e.g. *Picture: Sarah is in her car.*).
- "exercises": every exercise on the right page (N.1, N.2 …), "number" = "N.1" etc.
  * Choose kind: gap (fill in), choice (choose correct / which is right), match (which goes with which), correct (right or wrong? correct the sentence), short (write a sentence / open answer), truefalse.
  * "instruction" = the printed instruction (English, as in the book). "example" = the worked example (item 1 usually) — do NOT include it in items.
  * gap: write the sentence with "_____" for each blank; if there are several blanks, answer parts are joined with "|" in order. Put verbs given in brackets in the prompt, e.g. "Please don't make so much noise. I _____ (try) to work."
  * choice: options = the alternatives printed in the sentence (e.g. "is ringing / rings"), prompt = sentence with "_____" where the choice goes.
  * match: items = pairs, prompt = left part, answer = matching right part (full text, not a letter).
  * correct: prompt = the sentence as printed; answer = the corrected sentence (or the same sentence if it is OK, and say "OK" in explanation).
  * short: prompt = the task for this item; answer = model answer from the Key.
  * If the instruction gives a list of words/verbs to use, put them in "wordBank".
  * answers: take them from the Key text (answersFromKey=true). Add common equivalent forms to "alternatives" (contractions: isn't / is not, I'm / I am; and every alternative printed in the Key with "/" or "or"). If the Key does not contain this exercise, solve it yourself (answersFromKey=false).
  * Exercises that need personal answers ("Write about yourself") → kind "short", answer = example answer from the Key.
- Text must be clean English (fix OCR noise like "^", "■", broken words).`

interface UnitJson {
  unit: number
  title: string
  pdfPages: [number, number]
  bookPages: [number, number]
  sections: Array<{ id: string; title?: string; content: string }>
  exercises: Array<{
    number: string
    kind: string
    instruction: string
    example?: string
    wordBank?: string[]
    answersFromKey: boolean
    items: Array<{ prompt: string; options?: string[]; answer: string; alternatives?: string[]; explanation?: string }>
  }>
  model: string
  createdAt: string
}

async function processUnit(n: number): Promise<UnitJson> {
  const L = leftPdfPage(n)
  const R = L + 1
  const [pngL, pngR] = [await renderPng(L), await renderPng(R)]
  const id = String(n).padStart(3, '0')
  writeFileSync(join(PAGES, `unit-${id}-a.png`), pngL)
  writeFileSync(join(PAGES, `unit-${id}-b.png`), pngR)
  const [tL, tR, key] = [await pageText(L), await pageText(R), await keyFor(n)]

  const { data, model } = await fb.aiJson<Omit<UnitJson, 'unit' | 'pdfPages' | 'bookPages' | 'model' | 'createdAt'>>({
    schema: unitSchema,
    system: SYSTEM,
    temperature: 0.1,
    parts: [
      `UNIT ${n}. LEFT PAGE (explanation):`,
      fb.imagePart(pngL),
      `RIGHT PAGE (exercises):`,
      fb.imagePart(pngR),
      `OCR TEXT — LEFT PAGE:\n${tL}\n\nOCR TEXT — RIGHT PAGE:\n${tR}\n\nKEY TO EXERCISES (OCR, unit ${n}):\n${key || '(not found)'}`,
    ],
  })
  if (!data.sections?.length || !data.exercises?.length) throw new Error(`Unit ${n}: bo'sh natija`)
  return {
    unit: n,
    title: data.title.replace(/^unit\s*\d+\s*[.:-]?\s*/i, '').trim(),
    pdfPages: [L, R],
    bookPages: [L - BOOK_OFFSET, R - BOOK_OFFSET],
    sections: data.sections,
    exercises: data.exercises.map((e) => ({ ...e, items: (e.items ?? []).filter((i) => i.prompt?.trim() && i.answer?.trim()) })).filter((e) => e.items.length),
    model,
    createdAt: new Date().toISOString(),
  }
}

// ---------- Firestore seed ----------
async function seed(units: number[]) {
  await fb.signIn()
  let batch = writeBatch(fb.db)
  let k = 0
  for (const n of units) {
    const f = join(OUT, `unit-${String(n).padStart(3, '0')}.json`)
    if (!existsSync(f)) continue
    const u = JSON.parse(readFileSync(f, 'utf8')) as UnitJson
    batch.set(doc(fb.db, 'users/me/murphyUnits', `u${String(n).padStart(3, '0')}`), { ...u, reviewed: false })
    if (++k % 20 === 0) {
      await batch.commit()
      batch = writeBatch(fb.db)
    }
  }
  await batch.commit()
  console.log(`Firestore'ga yozildi: ${k} ta unit`)
}

// ---------- Asosiy ----------
const units = opt('units') ? parseRange(opt('units')!) : flag('all') ? Array.from({ length: 145 }, (_, i) => i + 1) : planUnits()

if (flag('seed')) {
  await seed(units)
  process.exit(0)
}

await fb.signIn()
let done = 0
let failed = 0
const fileOf = (n: number) => join(OUT, `unit-${String(n).padStart(3, '0')}.json`)
const todo = units.filter((n) => flag('force') || !existsSync(fileOf(n)))
console.log(`Ishlanadi: ${todo.length} ta unit (${units.length - todo.length} tasi tayyor)`)
const PARALLEL = Number(opt('parallel') ?? 2)
let cursor = 0
async function worker() {
  while (cursor < todo.length) await runOne(todo[cursor++])
}
async function runOne(n: number) {
  const f = fileOf(n)
  const t0 = Date.now()
  try {
    const u = await processUnit(n)
    writeFileSync(f, JSON.stringify(u, null, 2))
    // Darhol Firestore'ga ham (ilova ochiq bo'lsa unit paydo bo'ladi)
    await setDoc(doc(fb.db, 'users/me/murphyUnits', `u${String(n).padStart(3, '0')}`), { ...u, reviewed: false })
    done++
    console.log(`✓ Unit ${n}: ${u.title} — ${u.sections.length} bo'lim, ${u.exercises.length} mashq (${((Date.now() - t0) / 1000).toFixed(0)}s, ${u.model})`)
  } catch (e) {
    failed++
    console.log(`✗ Unit ${n}: ${e instanceof Error ? e.message.slice(0, 200) : e}`)
  }
}
await Promise.all(Array.from({ length: PARALLEL }, worker))
console.log(`Tayyor: ${done} ta yangi, ${failed} ta xato. Qayta ishga tushirsangiz xatolar qayta urinib ko'riladi.`)
process.exit(0)
