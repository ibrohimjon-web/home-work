import { Bytes, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore'
import { deleteObject, getBlob, getStorage, ref as storageRef, uploadBytesResumable } from 'firebase/storage'
import { firebaseApp, firestore } from '@/lib/firebase'
import { createCollectionStore } from '@/lib/collectionStore'
import { userCol, userDoc } from './db'

/**
 * Fayllar (PDF, audio, rasm).
 *  - "firestore" (Spark reja): fayl ~900 KB bo'laklarga bo'linib users/me/fileChunks da saqlanadi.
 *  - "storage" (Blaze reja): Firebase Storage, users/me/files/<id>/<nom>.
 * Ma'lumot (nom, hajm, turi) har doim users/me/files/<id> da.
 */
export type FileBackend = 'firestore' | 'storage'
const BACKEND: FileBackend = import.meta.env.VITE_FILE_BACKEND === 'storage' ? 'storage' : 'firestore'
const CHUNK = 900 * 1024

export type FileCategory = 'murphy' | 'destination' | 'reading' | 'listening' | 'other'

export const CATEGORY_LABELS: Record<FileCategory, string> = {
  murphy: 'Murphy',
  destination: 'Destination',
  reading: 'Reading',
  listening: 'Listening',
  other: 'Boshqa',
}

export interface StoredFile {
  id: string
  name: string
  type: string
  size: number
  category: FileCategory
  backend: FileBackend
  chunks: number
  status: 'uploading' | 'ready'
  storagePath?: string
  createdAt: number
}

export const useFiles = createCollectionStore<StoredFile>('files', (id, d) => ({
  id,
  name: d.name,
  type: d.type,
  size: d.size,
  category: d.category ?? 'other',
  backend: d.backend ?? 'firestore',
  chunks: d.chunks ?? 0,
  status: d.status ?? 'ready',
  storagePath: d.storagePath,
  createdAt: d.createdAt?.toMillis?.() ?? Date.now(),
}))

export function formatSize(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

export async function uploadFile(
  file: File | Blob,
  opts: { name?: string; category: FileCategory; onProgress?: (fraction: number) => void },
): Promise<StoredFile> {
  const id = doc(userCol('files')).id
  const name = opts.name ?? (file instanceof File ? file.name : 'fayl')
  const meta: Omit<StoredFile, 'id' | 'createdAt'> = {
    name,
    type: file.type || 'application/octet-stream',
    size: file.size,
    category: opts.category,
    backend: BACKEND,
    chunks: BACKEND === 'firestore' ? Math.max(1, Math.ceil(file.size / CHUNK)) : 0,
    status: 'uploading',
  }

  if (BACKEND === 'storage') {
    const path = `users/me/files/${id}/${name.replace(/[^\w.\- ]+/g, '_')}`
    await setDoc(userDoc('files', id), { ...meta, storagePath: path, createdAt: serverTimestamp() })
    const task = uploadBytesResumable(storageRef(getStorage(firebaseApp()), path), file, { contentType: meta.type })
    await new Promise<void>((res, rej) =>
      task.on('state_changed', (s) => opts.onProgress?.(s.bytesTransferred / s.totalBytes), rej, () => res()),
    )
    await updateDoc(userDoc('files', id), { status: 'ready' })
    return { ...meta, id, storagePath: path, status: 'ready', createdAt: Date.now() }
  }

  await setDoc(userDoc('files', id), { ...meta, createdAt: serverTimestamp() })
  const buf = new Uint8Array(await file.arrayBuffer())
  // 4 tadan bo'lak bitta batch'da (so'rov chegarasi 10 MB) — alohida yozishdan tezroq
  const PER_BATCH = 4
  for (let i = 0; i < meta.chunks; i += PER_BATCH) {
    const b = writeBatch(firestore())
    for (let k = i; k < Math.min(i + PER_BATCH, meta.chunks); k++)
      b.set(userDoc('fileChunks', `${id}_${k}`), { fileId: id, index: k, data: Bytes.fromUint8Array(buf.subarray(k * CHUNK, (k + 1) * CHUNK)) })
    await b.commit()
    opts.onProgress?.(Math.min(i + PER_BATCH, meta.chunks) / meta.chunks)
  }
  await updateDoc(userDoc('files', id), { status: 'ready' })
  return { ...meta, id, status: 'ready', createdAt: Date.now() }
}

const blobCache = new Map<string, Promise<Blob>>()

/** Faylni Blob sifatida o'qish (bir sessiyada keshlanadi) */
export function getFileBlob(f: StoredFile, onProgress?: (fraction: number) => void): Promise<Blob> {
  const cached = blobCache.get(f.id)
  if (cached) return cached
  const p = (async () => {
    if (f.backend === 'storage' && f.storagePath) return getBlob(storageRef(getStorage(firebaseApp()), f.storagePath))
    const parts: Uint8Array[] = new Array(f.chunks)
    let done = 0
    await Promise.all(
      Array.from({ length: f.chunks }, async (_, i) => {
        const snap = await getDoc(userDoc('fileChunks', `${f.id}_${i}`))
        if (!snap.exists()) throw new Error(`Fayl bo'lagi topilmadi (${i + 1}/${f.chunks})`)
        parts[i] = (snap.data().data as Bytes).toUint8Array()
        onProgress?.(++done / f.chunks)
      }),
    )
    return new Blob(parts as BlobPart[], { type: f.type })
  })()
  blobCache.set(f.id, p)
  p.catch(() => blobCache.delete(f.id))
  return p
}

export async function getFileMeta(id: string): Promise<StoredFile | null> {
  const s = await getDoc(userDoc('files', id))
  if (!s.exists()) return null
  const d = s.data()
  return { id, ...d, createdAt: d.createdAt?.toMillis?.() ?? 0 } as StoredFile
}

export async function renameFile(id: string, name: string, category?: FileCategory) {
  await updateDoc(userDoc('files', id), category ? { name, category } : { name })
}

export async function deleteFile(f: StoredFile) {
  blobCache.delete(f.id)
  if (f.backend === 'storage' && f.storagePath) {
    await deleteObject(storageRef(getStorage(firebaseApp()), f.storagePath)).catch(() => {})
  } else {
    const db = firestore()
    for (let i = 0; i < f.chunks; i += 400) {
      const b = writeBatch(db)
      for (let k = i; k < Math.min(i + 400, f.chunks); k++) b.delete(userDoc('fileChunks', `${f.id}_${k}`))
      await b.commit()
    }
  }
  await deleteDoc(userDoc('files', f.id))
}
