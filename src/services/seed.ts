import { doc, getDoc, serverTimestamp, writeBatch, type DocumentReference } from 'firebase/firestore'
import { firestore } from '@/lib/firebase'
import { userDoc, pad } from './db'
import { lessonsFromPlan } from './lessons'
import type { DestinationUnit, DestinationWord } from '@/types'

/** Seed versiyasi. Ma'lumotlar tuzilmasi o'zgarsa oshiriladi. */
export const SEED_VERSION = 1

type Write = [DocumentReference, Record<string, unknown>]

async function commitInChunks(writes: Write[], onProgress?: (done: number, total: number) => void) {
  const db = firestore()
  for (let i = 0; i < writes.length; i += 400) {
    const batch = writeBatch(db)
    for (const [ref, data] of writes.slice(i, i + 400)) batch.set(ref, data)
    await batch.commit()
    onProgress?.(Math.min(i + 400, writes.length), writes.length)
  }
}

interface RawDestination {
  units: Array<{
    unit: number
    title: string
    sections: Array<{
      title: string
      entries: Array<{ word: string; translation: string; example?: string; exampleTranslation?: string; group?: string }>
    }>
  }>
}

/**
 * data/ dagi JSON'larni Firestore'ga bir martalik yozadi.
 * - users/me/meta/seed hujjati bor bo'lsa — hech narsa qilmaydi (dublikat bo'lmaydi).
 * - Hujjat ID'lari doimiy (lesson "01", so'z "u03-s1-007"), shuning uchun yarim yo'lda
 *   uzilib qolib qayta ishga tushsa ham dublikat paydo bo'lmaydi.
 */
export async function seedIfNeeded(onProgress?: (done: number, total: number) => void): Promise<boolean> {
  const metaRef = doc(firestore(), 'users/me/meta/seed')
  const meta = await getDoc(metaRef)
  if (meta.exists() && (meta.data().version ?? 0) >= SEED_VERSION) return false

  const writes: Write[] = []

  for (const l of lessonsFromPlan()) {
    const { id, ...data } = l
    writes.push([userDoc('lessons', id), { ...data, createdAt: serverTimestamp() }])
  }

  // Katta JSON alohida chunk bo'lib, faqat seed paytida yuklanadi
  const dest = (await import('../../data/destination-b1.json')).default as RawDestination

  for (const u of dest.units) {
    const unitId = `u${pad(u.unit)}`
    const unit: Omit<DestinationUnit, 'id'> = {
      unit: u.unit,
      title: u.title,
      sections: u.sections.map((s) => s.title as DestinationUnit['sections'][number]),
      lessons: [],
    }
    writes.push([userDoc('destinationUnits', unitId), unit])
    u.sections.forEach((s, si) => {
      s.entries.forEach((e, ei) => {
        const w: Omit<DestinationWord, 'id'> = {
          unit: u.unit,
          section: s.title as DestinationWord['section'],
          sectionIndex: si,
          order: ei,
          word: e.word,
          translation: e.translation,
          example: e.example ?? '',
          exampleTranslation: e.exampleTranslation ?? '',
          group: e.group ?? null,
          learned: false,
        }
        writes.push([userDoc('destinationWords', `${unitId}-s${si}-${pad(ei, 3)}`), w])
      })
    })
  }

  await commitInChunks(writes, onProgress)
  const b = writeBatch(firestore())
  b.set(metaRef, { version: SEED_VERSION, seededAt: serverTimestamp(), count: writes.length })
  await b.commit()
  return true
}
