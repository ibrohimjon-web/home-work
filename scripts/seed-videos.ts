/**
 * Murphy video pleylisti (ZIS Academy — "Raymond Murphy Blue | Lesson N") → users/me/murphyVideos.
 * data/murphy-videos.tsv: "videoId<TAB>N" — videodagi "Lesson N" = Murphy Unit N.
 * Qo'lda o'zgartirilgan unit va saqlangan joy (position) saqlanib qoladi.
 *   npm run videos
 */
import { readFileSync } from 'node:fs'
import { doc, getDocs, collection, writeBatch } from 'firebase/firestore'
import { db, signIn } from './lib/firebase-node.ts'

const rows = readFileSync('data/murphy-videos.tsv', 'utf8')
  .split(/\r?\n/)
  .map((l) => l.trim().split('\t'))
  .filter((r) => r.length === 2 && /^[\w-]{11}$/.test(r[0]))
  .map(([id, n]) => ({ id, n: Number(n) }))

await signIn()
const existing = new Map((await getDocs(collection(db, 'users/me/murphyVideos'))).docs.map((d) => [d.id, d.data()]))
const b = writeBatch(db)
let added = 0
for (const r of rows) {
  const ex = existing.get(r.id)
  const title = `Raymond Murphy Blue | Lesson ${String(r.n).padStart(2, '0')} | ZIS Academy`
  // Unit qo'lda o'zgartirilgan bo'lsa — tegmaymiz
  b.set(doc(db, 'users/me/murphyVideos', r.id), { title, order: r.n, unit: ex && 'unit' in ex ? ex.unit : r.n }, { merge: true })
  if (!ex) added++
}
await b.commit()
console.log(`✓ ${rows.length} ta video (${added} ta yangi) — har biri Unit N ga biriktirildi`)
process.exit(0)
