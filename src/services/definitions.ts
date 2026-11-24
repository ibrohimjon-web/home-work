import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore'
import { firestore } from '@/lib/firebase'
import { createCollectionStore } from '@/lib/collectionStore'
import { userCol, userDoc, pad } from './db'
import type { Definition, DefinitionInput } from '@/types'

export const useDefinitions = createCollectionStore<Definition>('definitions', (id, d) => ({
  id,
  lesson: d.lesson,
  word: d.word ?? '',
  wordTranslation: d.wordTranslation ?? '',
  definition: d.definition ?? '',
  definitionTranslation: d.definitionTranslation ?? '',
  createdAt: d.order ?? d.createdAt?.toMillis?.() ?? 0,
}))

/** Solishtirish uchun: katta-kichik harf, ortiqcha probel va tinish belgilari hisobga olinmaydi */
export const normWord = (s: string) =>
  s
    .toLowerCase()
    .replace(/[‘’ʻʼ`]/g, "'")
    .replace(/[.,;:!?"]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()

export function sortDefs(items: Definition[]) {
  return [...items].sort((a, b) => a.lesson - b.lesson || a.createdAt - b.createdAt || a.word.localeCompare(b.word))
}

/** Lesson nomini (mavzusini) saqlash. 25 dan katta lesson bo'lsa — yangi lesson hujjati ochiladi. */
export async function setLessonTopic(lesson: number, topic: string) {
  const ref = userDoc('lessons', pad(lesson))
  const snap = await getDoc(ref)
  if (snap.exists()) await updateDoc(ref, { topic })
  else
    await setDoc(ref, {
      number: lesson,
      title: `Lesson ${lesson}`,
      topic,
      note: null,
      murphyUnits: [],
      murphyMiniTest: null,
      readingPassages: [],
      readingMiniTest: null,
      destinationUnits: [],
      createdAt: serverTimestamp(),
    })
}

export type DupAction = 'add' | 'skip' | 'overwrite'

/**
 * So'zlarni qo'shadi. Mavjudlari hech qachon o'chirilmaydi.
 * overwrite: { index → mavjud hujjat id } — ustiga yoziladi.
 */
export async function saveDefinitions(
  lesson: number,
  rows: DefinitionInput[],
  actions: Map<number, { action: DupAction; existingId?: string }> = new Map(),
) {
  const db = firestore()
  let added = 0
  let updated = 0
  let skipped = 0
  let batch = writeBatch(db)
  let n = 0
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]
    const a = actions.get(i)
    if (a?.action === 'skip') {
      skipped++
      continue
    }
    const data = {
      lesson,
      word: r.word.trim(),
      wordTranslation: r.wordTranslation.trim(),
      definition: r.definition.trim(),
      definitionTranslation: r.definitionTranslation.trim(),
      updatedAt: serverTimestamp(),
    }
    if (a?.action === 'overwrite' && a.existingId) {
      batch.update(userDoc('definitions', a.existingId), data)
      updated++
    } else {
      // createdAt tartibini saqlash uchun millisekundga indeks qo'shamiz
      batch.set(doc(userCol('definitions')), { ...data, createdAt: serverTimestamp(), order: Date.now() + i })
      added++
    }
    if (++n % 400 === 0) {
      await batch.commit()
      batch = writeBatch(db)
    }
  }
  await batch.commit()
  return { added, updated, skipped }
}

/**
 * JSON zaxiradan import. Hujjat ID'si saqlanadi: o'sha zaxirani ikki marta import qilsa dublikat bo'lmaydi.
 * Mavjud boshqa so'zlarga tegilmaydi.
 */
export async function importDefinitions(data: {
  lessons: Array<{ lesson: number; topic: string }>
  items: Array<{ id?: string; lesson: number; word: string; wordTranslation?: string; definition?: string; definitionTranslation?: string; order?: number }>
}) {
  for (const l of data.lessons) if (l.topic) await setLessonTopic(Number(l.lesson), l.topic)
  const db = firestore()
  let batch = writeBatch(db)
  let n = 0
  for (const it of data.items) {
    const ref = it.id && /^[A-Za-z0-9_-]{1,100}$/.test(it.id) ? userDoc('definitions', it.id) : doc(userCol('definitions'))
    batch.set(
      ref,
      {
        lesson: Number(it.lesson),
        word: String(it.word),
        wordTranslation: String(it.wordTranslation ?? ''),
        definition: String(it.definition ?? ''),
        definitionTranslation: String(it.definitionTranslation ?? ''),
        order: Number(it.order) || Date.now() + n,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    )
    if (++n % 400 === 0) {
      await batch.commit()
      batch = writeBatch(db)
    }
  }
  await batch.commit()
  return n
}

export async function updateDefinition(id: string, data: Partial<DefinitionInput & { lesson: number }>) {
  await updateDoc(userDoc('definitions', id), { ...data, updatedAt: serverTimestamp() })
}

export async function deleteDefinition(id: string) {
  await deleteDoc(userDoc('definitions', id))
}

export async function deleteDefinitions(ids: string[]) {
  const db = firestore()
  for (let i = 0; i < ids.length; i += 400) {
    const b = writeBatch(db)
    ids.slice(i, i + 400).forEach((id) => b.delete(userDoc('definitions', id)))
    await b.commit()
  }
}
