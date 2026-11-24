import { onSnapshot, orderBy, query, updateDoc } from 'firebase/firestore'
import plan from '../../data/lesson-plan.json'
import { isFirebaseConfigured } from '@/lib/firebase'
import { userCol, userDoc, pad } from './db'
import type { Lesson } from '@/types'

interface PlanLesson {
  lesson: number
  note: string | null
  murphyUnits: number[]
  murphyMiniTest: string | null
  readingPassages: string[]
  readingMiniTest: string | null
}

/** lesson-plan.json → Lesson[] (seed va Firebase sozlanmagan holat uchun) */
export function lessonsFromPlan(): Lesson[] {
  return (plan.lessons as PlanLesson[]).map((l) => ({
    id: pad(l.lesson),
    number: l.lesson,
    title: `Lesson ${l.lesson}`,
    note: l.note,
    murphyUnits: l.murphyUnits,
    murphyMiniTest: l.murphyMiniTest,
    readingPassages: l.readingPassages,
    readingMiniTest: l.readingMiniTest,
    destinationUnits: [],
  }))
}

export function subscribeLessons(cb: (lessons: Lesson[]) => void, onError?: (e: Error) => void): () => void {
  if (!isFirebaseConfigured) {
    cb(lessonsFromPlan())
    return () => {}
  }
  return onSnapshot(
    query(userCol('lessons'), orderBy('number')),
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Lesson, 'id'>) }))),
    (e) => onError?.(e),
  )
}

export async function updateLesson(id: string, data: Partial<Omit<Lesson, 'id'>>) {
  await updateDoc(userDoc('lessons', id), data)
}
