import { arrayRemove, arrayUnion, doc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore'
import { firestore } from '@/lib/firebase'
import { createCollectionStore } from '@/lib/collectionStore'
import { userCol, userDoc, pad } from './db'
import type { DestinationSectionTitle, DestinationUnit, DestinationWord } from '@/types'
import type { ExerciseSet } from '@/types/exercise'

export const SECTION_ORDER: DestinationSectionTitle[] = [
  'Topic vocabulary',
  'Phrasal verbs',
  'Prepositional phrases',
  'Word formation',
  'Word patterns',
]

export const SECTION_UZ: Record<DestinationSectionTitle, string> = {
  'Topic vocabulary': "Mavzu so'zlari",
  'Phrasal verbs': "Frazali fe'llar",
  'Prepositional phrases': 'Predlogli iboralar',
  'Word formation': "So'z yasalishi",
  'Word patterns': "So'z qoliplari",
}

export const GROUP_UZ: Record<string, string> = { adjectives: 'Sifatlar (adjectives)', verbs: "Fe'llar (verbs)", nouns: 'Otlar (nouns)' }

export const useDestinationUnits = createCollectionStore<DestinationUnit>('destinationUnits', (id, d) => ({
  id,
  unit: d.unit,
  title: d.title,
  sections: d.sections ?? SECTION_ORDER,
  lessons: d.lessons ?? [],
}))

export const useDestinationWords = createCollectionStore<DestinationWord>('destinationWords', (id, d) => ({
  id,
  unit: d.unit,
  section: d.section,
  sectionIndex: d.sectionIndex ?? SECTION_ORDER.indexOf(d.section),
  order: d.order ?? 0,
  word: d.word ?? '',
  translation: d.translation ?? '',
  example: d.example ?? '',
  exampleTranslation: d.exampleTranslation ?? '',
  group: d.group ?? null,
  learned: !!d.learned,
}))

export function sortWords(ws: DestinationWord[]) {
  return [...ws].sort((a, b) => a.unit - b.unit || a.sectionIndex - b.sectionIndex || a.order - b.order)
}

/** "Fun And Games" → "Fun and Games" */
export function unitTitle(t: string) {
  return t.replace(/\b(And|The|Of|In)\b/g, (m, _p, off) => (off === 0 ? m : m.toLowerCase()))
}

export async function updateWord(id: string, data: Partial<Omit<DestinationWord, 'id'>>) {
  await updateDoc(userDoc('destinationWords', id), { ...data, updatedAt: serverTimestamp() })
}

export async function setLearned(id: string, learned: boolean) {
  await updateDoc(userDoc('destinationWords', id), { learned })
}

export async function addWord(w: Omit<DestinationWord, 'id' | 'order' | 'learned' | 'sectionIndex'>, order: number) {
  const ref = doc(userCol('destinationWords'))
  await setDoc(ref, {
    ...w,
    sectionIndex: SECTION_ORDER.indexOf(w.section),
    order,
    learned: false,
    custom: true,
    createdAt: serverTimestamp(),
  })
}

export async function deleteWord(id: string) {
  const b = writeBatch(firestore())
  b.delete(userDoc('destinationWords', id))
  await b.commit()
}

/** Unitni lessonlarga biriktirish — unit va lesson hujjatlari birga yangilanadi */
export async function setUnitLessons(unit: number, next: number[], prev: number[]) {
  const b = writeBatch(firestore())
  b.update(userDoc('destinationUnits', `u${pad(unit)}`), { lessons: [...next].sort((a, c) => a - c) })
  for (const l of next.filter((x) => !prev.includes(x))) b.update(userDoc('lessons', pad(l)), { destinationUnits: arrayUnion(unit) })
  for (const l of prev.filter((x) => !next.includes(x))) b.update(userDoc('lessons', pad(l)), { destinationUnits: arrayRemove(unit) })
  await b.commit()
}

// --- AI mashqlari (saqlanadi, qayta ochilganda so'rov yuborilmaydi) ---

export async function getUnitExercises(unit: number): Promise<ExerciseSet | null> {
  const s = await getDoc(userDoc('destinationExercises', `u${pad(unit)}`))
  return s.exists() ? (s.data() as ExerciseSet) : null
}

export async function saveUnitExercises(unit: number, set: ExerciseSet) {
  await setDoc(userDoc('destinationExercises', `u${pad(unit)}`), set)
}
