import { getDocs, Timestamp, writeBatch } from 'firebase/firestore'
import { firestore } from '@/lib/firebase'
import { userCol, userDoc } from './db'

/**
 * To'liq zaxiraga kiradigan kolleksiyalar (users/me/<name>).
 * Yangi bo'lim qo'shilganda shu ro'yxatga qo'shiladi.
 */
export const BACKUP_COLLECTIONS = ['lessons', 'definitions', 'destinationUnits', 'destinationWords', 'destinationExercises', 'testResults', 'testSentences', 'listening', 'readings', 'wordLookups', 'murphyUnits', 'murphyProgress', 'murphyVideos', 'presentations', 'recent', 'meta'] as const
// Fayllar (files, fileChunks) zaxiraga kirmaydi — ular katta; asl fayllar kompyuteringizda bor.

type Json = null | boolean | number | string | Json[] | { [k: string]: Json }

function encode(v: unknown): Json {
  if (v instanceof Timestamp) return { __ts: v.toMillis() }
  if (Array.isArray(v)) return v.map(encode)
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encode(x)]))
  return v as Json
}

function decode(v: Json): unknown {
  if (Array.isArray(v)) return v.map(decode)
  if (v && typeof v === 'object') {
    if (typeof v.__ts === 'number' && Object.keys(v).length === 1) return Timestamp.fromMillis(v.__ts)
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, decode(x)]))
  }
  return v
}

export interface FullBackup {
  app: 'homework-english'
  type: 'full-backup'
  version: 1
  exportedAt: string
  collections: Record<string, Record<string, Json>>
}

export async function exportAll(onProgress?: (name: string) => void): Promise<FullBackup> {
  const collections: FullBackup['collections'] = {}
  for (const name of BACKUP_COLLECTIONS) {
    onProgress?.(name)
    const snap = await getDocs(userCol(name))
    collections[name] = Object.fromEntries(snap.docs.map((d) => [d.id, encode(d.data())]))
  }
  return { app: 'homework-english', type: 'full-backup', version: 1, exportedAt: new Date().toISOString(), collections }
}

export function parseBackup(text: string): FullBackup {
  let d: FullBackup
  try {
    d = JSON.parse(text)
  } catch {
    throw new Error('Fayl JSON formatida emas')
  }
  if (d?.type !== 'full-backup' || !d.collections) throw new Error("Bu to'liq zaxira fayli emas")
  return d
}

export function backupSummary(b: FullBackup) {
  return Object.entries(b.collections).map(([name, docs]) => ({ name, count: Object.keys(docs).length }))
}

/**
 * Zaxirani tiklash: har hujjat o'z ID'si bilan yoziladi (merge). Zaxirada yo'q hujjatlar o'chirilmaydi.
 */
export async function importAll(b: FullBackup, onProgress?: (done: number, total: number) => void) {
  const known = new Set<string>(BACKUP_COLLECTIONS)
  const writes = Object.entries(b.collections)
    .filter(([name]) => known.has(name))
    .flatMap(([name, docs]) => Object.entries(docs).map(([id, data]) => ({ name, id, data })))
  const db = firestore()
  for (let i = 0; i < writes.length; i += 400) {
    const batch = writeBatch(db)
    for (const w of writes.slice(i, i + 400)) batch.set(userDoc(w.name, w.id), decode(w.data) as Record<string, unknown>, { merge: true })
    await batch.commit()
    onProgress?.(Math.min(i + 400, writes.length), writes.length)
  }
  return writes.length
}
