import { addDoc, deleteDoc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { Schema } from 'firebase/ai'
import { createCollectionStore } from '@/lib/collectionStore'
import { generateJson } from './ai'
import { userCol, userDoc } from './db'

export interface Slide {
  title: string
  bullets: string[]
  /** So'zlash matni (speaker notes) */
  notes: string
}

export interface Presentation {
  id: string
  topic: string
  lesson: number | null
  requirements: string
  slides: Slide[]
  /** Taqdimotda ishlatilgan "mening so'zlarim" */
  usedWords: string[]
  source: 'ai' | 'manual'
  createdAt: number
  updatedAt: number
}

export const usePresentations = createCollectionStore<Presentation>('presentations', (id, d) => ({
  id,
  topic: d.topic ?? '',
  lesson: d.lesson ?? null,
  requirements: d.requirements ?? '',
  slides: d.slides ?? [],
  usedWords: d.usedWords ?? [],
  source: d.source ?? 'manual',
  createdAt: d.createdAt?.toMillis?.() ?? 0,
  updatedAt: d.updatedAt?.toMillis?.() ?? d.clientUpdated ?? 0,
}))

export const emptySlide = (): Slide => ({ title: '', bullets: [''], notes: '' })

export async function createPresentation(data: Pick<Presentation, 'topic' | 'lesson' | 'requirements'> & Partial<Pick<Presentation, 'slides' | 'usedWords' | 'source'>>) {
  const ref = await addDoc(userCol('presentations'), {
    slides: [emptySlide()],
    usedWords: [],
    source: 'manual',
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    clientUpdated: Date.now(),
  })
  return ref.id
}

export async function updatePresentation(id: string, data: Partial<Omit<Presentation, 'id' | 'createdAt' | 'updatedAt'>>) {
  await updateDoc(userDoc('presentations', id), { ...JSON.parse(JSON.stringify(data)), updatedAt: serverTimestamp(), clientUpdated: Date.now() })
}

export async function deletePresentation(id: string) {
  await deleteDoc(userDoc('presentations', id))
}

const schema = Schema.object({
  properties: {
    slides: Schema.array({
      items: Schema.object({
        properties: {
          title: Schema.string(),
          bullets: Schema.array({ items: Schema.string() }),
          notes: Schema.string(),
        },
      }),
    }),
    usedWords: Schema.array({ items: Schema.string() }),
  },
})

/**
 * AI taqdimot tuzadi: talablarga mos slaydlar (sarlavha + 3–5 band) va har slayd uchun so'zlash matni.
 * O'quvchining so'zlari imkon qadar ishlatiladi va **qalin** qilib belgilanadi.
 */
export async function generatePresentation(topic: string, requirements: string, myWords: string[]) {
  const res = await generateJson<{ slides: Slide[]; usedWords: string[] }>({
    schema,
    tier: 'smart',
    temperature: 0.6,
    timeoutMs: 180_000,
    maxOutputTokens: 8000,
    system: `You are an English teacher helping a B1–B2 learner prepare a short oral presentation.
Rules:
- Cover EVERY requirement/question the learner lists, in a logical order (intro → points → conclusion). One requirement may take one slide.
- 5–9 slides. Each slide: short title, 3–5 short bullet points (max ~10 words each).
- "notes": what the learner will SAY for this slide — natural spoken English, simple B1–B2 sentences, 60–120 words, first person, friendly.
- Use as many of the learner's own vocabulary words as naturally possible (in bullets and notes). Wrap every used learner word in **double asterisks** exactly as it appears in the text.
- "usedWords": the learner words you actually used (dictionary form, as given in the list).
- No markdown other than **bold**. No emojis.`,
    prompt: `TOPIC: ${topic}\n\nREQUIREMENTS / QUESTIONS:\n${requirements || '(none — make a standard short presentation on the topic)'}\n\nLEARNER'S VOCABULARY (use where natural):\n${myWords.slice(0, 150).join(', ')}`,
  })
  const slides = (res.slides ?? [])
    .map((s) => ({ title: (s.title ?? '').trim(), bullets: (s.bullets ?? []).map((b) => b.trim()).filter(Boolean), notes: (s.notes ?? '').trim() }))
    .filter((s) => s.title || s.bullets.length)
  if (!slides.length) throw new Error("AI taqdimot tuza olmadi. Qayta urinib ko'ring.")
  return { slides, usedWords: [...new Set((res.usedWords ?? []).map((w) => w.trim()).filter(Boolean))] }
}

/** "**word**" belgilarini olib tashlash (eksport uchun) */
export const plain = (s: string) => s.replace(/\*\*/g, '')
