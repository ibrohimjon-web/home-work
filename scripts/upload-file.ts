/**
 * Kompyuterdagi faylni ilovaning "Kerakli fayllar" bo'limiga yuklash (ilovadagi bilan bir xil format).
 *   npm run upload -- --file "C:\...\kitob.pdf" --category murphy [--name "Murphy — English Grammar in Use.pdf"]
 * Shu nom va bo'limdagi fayl allaqachon bo'lsa — qayta yuklanmaydi.
 */
import { readFileSync, statSync } from 'node:fs'
import { basename, extname } from 'node:path'
import { Bytes, collection, doc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore'
import { db, signIn } from './lib/firebase-node.ts'

const args = process.argv.slice(2)
const opt = (n: string) => {
  const i = args.indexOf(`--${n}`)
  return i >= 0 ? args[i + 1] : undefined
}
const file = opt('file')
const category = opt('category') ?? 'other'
if (!file) throw new Error('--file kerak')
const name = opt('name') ?? basename(file)
const TYPES: Record<string, string> = { '.pdf': 'application/pdf', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.jpg': 'image/jpeg', '.png': 'image/png' }
const type = TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream'

await signIn()
const existing = await getDocs(query(collection(db, 'users/me/files'), where('name', '==', name), where('category', '==', category)))
if (existing.docs.some((d) => d.data().status === 'ready')) {
  console.log(`= "${name}" allaqachon yuklangan — o'tkazildi`)
  process.exit(0)
}

const buf = readFileSync(file)
const CHUNK = 900 * 1024
const chunks = Math.max(1, Math.ceil(buf.length / CHUNK))
const id = doc(collection(db, 'users/me/files')).id
await setDoc(doc(db, 'users/me/files', id), {
  name,
  type,
  size: statSync(file).size,
  category,
  backend: 'firestore',
  chunks,
  status: 'uploading',
  createdAt: serverTimestamp(),
})
const t0 = Date.now()
for (let i = 0; i < chunks; i += 4) {
  const b = writeBatch(db)
  for (let k = i; k < Math.min(i + 4, chunks); k++)
    b.set(doc(db, 'users/me/fileChunks', `${id}_${k}`), { fileId: id, index: k, data: Bytes.fromUint8Array(new Uint8Array(buf.subarray(k * CHUNK, (k + 1) * CHUNK))) })
  for (let attempt = 0; ; attempt++) {
    try {
      await b.commit()
      break
    } catch (e) {
      if (attempt >= 5) throw e
      console.log(`  qayta urinish (${e instanceof Error ? e.message.slice(0, 60) : e})`)
      await new Promise((r) => setTimeout(r, 10000 * (attempt + 1)))
    }
  }
  console.log(`  ${Math.min(i + 4, chunks)}/${chunks} bo'lak (${((Date.now() - t0) / 1000).toFixed(0)}s)`)
}
await updateDoc(doc(db, 'users/me/files', id), { status: 'ready' })
console.log(`✓ "${name}" yuklandi (${(buf.length / 1024 / 1024).toFixed(1)} MB, ${chunks} bo'lak, ${((Date.now() - t0) / 1000).toFixed(0)}s)`)
process.exit(0)
