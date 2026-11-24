import { deleteDoc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore'
import { Schema } from 'firebase/ai'
import { firestore } from '@/lib/firebase'
import { createCollectionStore } from '@/lib/collectionStore'
import { generateJson } from './ai'
import { generateExercisesParallel } from './exerciseGen'
import { userDoc, pad } from './db'
import type { Exercise, ExerciseSet } from '@/types/exercise'

export interface MurphyExercise {
  number: string
  kind: Exercise['kind']
  instruction: string
  example?: string
  wordBank?: string[]
  answersFromKey: boolean
  items: Exercise['items']
}

export interface MurphyUnit {
  id: string // u001
  unit: number
  title: string
  pdfPages: [number, number]
  bookPages: [number, number]
  sections: Array<{ id: string; title?: string; content: string }>
  exercises: MurphyExercise[]
  reviewed: boolean
  explanation?: { markdown: string; createdAt: number }
  extra?: ExerciseSet
}

export interface MurphyProgress {
  id: string
  done: boolean
  results: Record<string, { correct: number; total: number; at: number }>
}

export interface MurphyVideo {
  id: string // YouTube videoId
  title: string
  unit: number | null
  position: number
  duration: number
  order: number
}

export const unitId = (n: number) => `u${pad(n, 3)}`

export const useMurphyUnits = createCollectionStore<MurphyUnit>('murphyUnits', (id, d) => ({ id, ...(d as Omit<MurphyUnit, 'id'>) }))
export const useMurphyProgress = createCollectionStore<MurphyProgress>('murphyProgress', (id, d) => ({
  id,
  done: !!d.done,
  results: d.results ?? {},
}))
export const useMurphyVideos = createCollectionStore<MurphyVideo>('murphyVideos', (id, d) => ({
  id,
  title: d.title ?? '',
  unit: d.unit ?? null,
  position: d.position ?? 0,
  duration: d.duration ?? 0,
  order: d.order ?? 0,
}))

/** Kitob mashqini ilova formatiga */
export function toExercise(e: MurphyExercise): Exercise {
  // Kitobdagi tayyor misol (bo'sh joysiz, javobi ichida) savol bo'lib kirib qolgan bo'lsa — olib tashlaymiz
  const items =
    e.kind === 'gap'
      ? e.items.filter((it) => /_{2,}/.test(it.prompt) || !it.prompt.toLowerCase().includes(it.answer.split('|')[0].toLowerCase()))
      : e.items
  return {
    kind: e.kind,
    title: e.number,
    instruction: e.example ? `${e.instruction}\nMisol: ${e.example}` : e.instruction,
    wordBank: e.wordBank?.length ? e.wordBank : undefined,
    items,
    aiAnswers: !e.answersFromKey,
    origin: 'page',
  }
}

export async function saveUnit(n: number, data: Partial<Omit<MurphyUnit, 'id'>>) {
  await updateDoc(userDoc('murphyUnits', unitId(n)), JSON.parse(JSON.stringify({ ...data, updatedAt: Date.now() })))
}

export async function setUnitDone(n: number, done: boolean) {
  await setDoc(userDoc('murphyProgress', unitId(n)), { done, updatedAt: serverTimestamp() }, { merge: true })
}

export async function saveExerciseResult(n: number, exNumber: string, correct: number, total: number) {
  await setDoc(
    userDoc('murphyProgress', unitId(n)),
    { results: { [exNumber.replace(/\./g, '_')]: { correct, total, at: Date.now() } }, updatedAt: serverTimestamp() },
    { merge: true },
  )
}

// ---------- AI: qoidani o'zbekcha tushuntirish ----------

const explainSchema = Schema.object({ properties: { markdown: Schema.string() } })

export async function explainUnit(u: MurphyUnit, myWords: string[]): Promise<string> {
  const book = u.sections.map((s) => `### ${s.id}${s.title ? ` ${s.title}` : ''}\n${s.content}`).join('\n\n')
  const res = await generateJson<{ markdown: string }>({
    schema: explainSchema,
    tier: 'smart',
    temperature: 0.4,
    timeoutMs: 180_000,
    system: `Sen o'zbek o'quvchilari uchun ingliz grammatikasini tushuntiradigan tajribali o'qituvchisan.
Javobni Markdown'da, o'zbek tilida (lotin yozuvi) yoz. Inglizcha grammatik atamalarni qavsda ber, masalan: hozirgi davomli zamon (present continuous).
Aynan shu 5 ta sarlavhani yoz (sarlavha alohida qatorda, matni keyingi qatorlarda):
## Qoida qisqacha
(2-3 gap)
## Qanday yasaladi
(jadval: | Shaxs | Tasdiq | Inkor | So'roq | yoki sxema)
## Qachon ishlatiladi
(har holat: raqamli band, 1 gap izoh, keyin 2 ta inglizcha misol "- ..." ko'rinishida, har misoldan keyin yangi qatorda o'zbekcha tarjima *kursivda*)
## Ko'p qilinadigan xatolar
(- ❌ noto'g'ri → ✅ to'g'ri)
## Esda tuting
(3-4 qisqa band)
Misollarda IMKON QADAR o'quvchining quyidagi so'zlaridan foydalan va ularni **qalin** qilib ajrat. Sodda B1 darajada yoz.`,
    prompt: `Murphy, English Grammar in Use — Unit ${u.unit}: ${u.title}\n\nKITOBDAGI TUSHUNTIRISH:\n${book}\n\nO'QUVCHINING SO'ZLARI (Definitions va Destination'dan):\n${myWords.slice(0, 80).join(', ')}`,
  })
  if (!res.markdown?.trim()) throw new Error("AI tushuntirish yoza olmadi")
  return res.markdown.trim()
}

export async function saveExplanation(n: number, markdown: string) {
  await saveUnit(n, { explanation: { markdown, createdAt: Date.now() } })
}

// ---------- AI: qo'shimcha mashqlar (mening so'zlarim bilan) ----------

export async function extraExercises(u: MurphyUnit, myWords: string[]): Promise<ExerciseSet> {
  const book = u.sections.map((s) => s.content).join('\n\n')
  return generateExercisesParallel({
    context: `Grammatika: Murphy Unit ${u.unit} — ${u.title}.\nQoida (kitobdan):\n${book.slice(0, 6000)}\n\nGaplarda imkon qadar o'quvchining so'zlarini ishlat: ${myWords.slice(0, 60).join(', ')}`,
    tasks: [
      "kind=\"gap\" — shu grammatika bo'yicha 8 ta gap, fe'l qavsda beriladi: \"She _____ (work) now.\"",
      'kind="choice" — 6 ta savol: gapdagi ikki-uch variantdan to\'g\'ri grammatik shaklni tanlash.',
      "kind=\"correct\" — shu grammatika bo'yicha 5 ta xato gap (har birida bitta grammatik xato).",
    ],
  })
}

// ---------- Videolar ----------

/** Video nomidan unit raqamini topish: "Unit 12", "unit-12", "U12", "12-unit", "Lesson 12" */
export function unitFromTitle(title: string): number | null {
  const m =
    title.match(/\bunit\s*[-#:.]?\s*(\d{1,3})\b/i) ??
    title.match(/\bu\s?(\d{1,3})\b/i) ??
    title.match(/\b(\d{1,3})\s*[-–.]?\s*unit\b/i) ??
    title.match(/^\s*(\d{1,3})\s*[-–.:)]\s/)
  const n = m ? Number(m[1]) : NaN
  return n >= 1 && n <= 145 ? n : null
}

export function parseYouTubeId(s: string): string | null {
  const t = s.trim()
  if (/^[\w-]{11}$/.test(t)) return t
  const m = t.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([\w-]{11})/)
  return m ? m[1] : null
}

/** YouTube Data API v3 orqali pleylist (kalit .env da bo'lsa) */
export async function fetchPlaylist(playlistId: string, apiKey: string): Promise<Array<{ id: string; title: string }>> {
  const out: Array<{ id: string; title: string }> = []
  let page = ''
  do {
    const url = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&maxResults=50&playlistId=${encodeURIComponent(playlistId)}&key=${encodeURIComponent(apiKey)}${page ? `&pageToken=${page}` : ''}`
    const r = await fetch(url)
    const j = await r.json()
    if (!r.ok) throw new Error(j.error?.message ?? `YouTube API xatosi (${r.status})`)
    for (const it of j.items ?? []) {
      const id = it.snippet?.resourceId?.videoId
      if (id && it.snippet.title !== 'Private video' && it.snippet.title !== 'Deleted video') out.push({ id, title: it.snippet.title })
    }
    page = j.nextPageToken ?? ''
  } while (page)
  return out
}

/** Kalitsiz: oEmbed orqali video nomini olish */
export async function fetchVideoTitle(id: string): Promise<string> {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`)
    if (!r.ok) return ''
    return ((await r.json()).title as string) ?? ''
  } catch {
    return ''
  }
}

export async function saveVideos(list: Array<{ id: string; title: string; unit: number | null }>, startOrder = 0) {
  const db = firestore()
  for (let i = 0; i < list.length; i += 400) {
    const b = writeBatch(db)
    list.slice(i, i + 400).forEach((v, k) => b.set(userDoc('murphyVideos', v.id), { title: v.title, unit: v.unit, order: startOrder + i + k }, { merge: true }))
    await b.commit()
  }
}

export async function setVideoUnit(id: string, unit: number | null) {
  await updateDoc(userDoc('murphyVideos', id), { unit })
}

export async function saveVideoPosition(id: string, position: number, duration: number) {
  await setDoc(userDoc('murphyVideos', id), { position: Math.round(position), duration: Math.round(duration) }, { merge: true })
}

export async function deleteVideo(id: string) {
  await deleteDoc(userDoc('murphyVideos', id))
}

export async function getUnitDoc(n: number) {
  const s = await getDoc(userDoc('murphyUnits', unitId(n)))
  return s.exists() ? ({ id: s.id, ...s.data() } as MurphyUnit) : null
}
