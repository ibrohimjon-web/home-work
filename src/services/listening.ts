import { addDoc, deleteDoc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { Schema } from 'firebase/ai'
import { createCollectionStore } from '@/lib/collectionStore'
import { fileToPart, generateJson, AiUserError } from './ai'
import { deleteFile, getFileMeta, uploadFile } from './files'
import { userCol, userDoc } from './db'

export interface Segment {
  start: number // soniya
  end?: number
  text: string
}

export interface ListeningItem {
  id: string
  title: string
  lesson: number | null
  fileId: string
  fileName: string
  fileType: string
  size: number
  duration: number
  transcript: Segment[] | null
  transcriptSource: 'ai' | 'manual' | null
  lastPosition: number
  createdAt: number
}

export const AUDIO_ACCEPT = '.mp3,.m4a,.wav,.ogg,.aac,.webm,audio/*'

export const useListening = createCollectionStore<ListeningItem>('listening', (id, d) => ({
  id,
  title: d.title ?? '',
  lesson: d.lesson ?? null,
  fileId: d.fileId,
  fileName: d.fileName ?? '',
  fileType: d.fileType ?? 'audio/mpeg',
  size: d.size ?? 0,
  duration: d.duration ?? 0,
  transcript: d.transcript ?? null,
  transcriptSource: d.transcriptSource ?? null,
  lastPosition: d.lastPosition ?? 0,
  createdAt: d.createdAt?.toMillis?.() ?? Date.now(),
}))

/** Audio davomiyligini brauzerda aniqlash */
function audioDuration(file: Blob): Promise<number> {
  return new Promise((res) => {
    const a = new Audio()
    const url = URL.createObjectURL(file)
    a.preload = 'metadata'
    a.onloadedmetadata = () => {
      res(Number.isFinite(a.duration) ? a.duration : 0)
      URL.revokeObjectURL(url)
    }
    a.onerror = () => {
      res(0)
      URL.revokeObjectURL(url)
    }
    a.src = url
  })
}

export async function addListening(opts: { title: string; lesson: number | null; file: File; onProgress?: (p: number) => void }) {
  const duration = await audioDuration(opts.file)
  const stored = await uploadFile(opts.file, { category: 'listening', onProgress: opts.onProgress })
  const ref = await addDoc(userCol('listening'), {
    title: opts.title.trim() || opts.file.name.replace(/\.[^.]+$/, ''),
    lesson: opts.lesson,
    fileId: stored.id,
    fileName: opts.file.name,
    fileType: stored.type,
    size: stored.size,
    duration,
    transcript: null,
    transcriptSource: null,
    lastPosition: 0,
    createdAt: serverTimestamp(),
  })
  return ref.id
}

export async function updateListening(id: string, data: Partial<Omit<ListeningItem, 'id' | 'createdAt'>>) {
  await updateDoc(userDoc('listening', id), data)
}

export async function deleteListening(item: ListeningItem) {
  const meta = await getFileMeta(item.fileId)
  if (meta) await deleteFile(meta)
  await deleteDoc(userDoc('listening', item.id))
}

// ---------- Transcript ----------

export function fmtTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

/** "1:23" / "01:02:03" / "83.5" → soniya */
export function parseTime(s: string): number | null {
  const t = s.trim()
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t)
  const m = t.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d+))?$/)
  if (!m) return null
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + (m[4] ? Number(`0.${m[4]}`) : 0)
}

/** Matn ko'rinishi: har qator "[1:23] Gap matni" */
export function transcriptToText(segs: Segment[]) {
  return segs.map((s) => `[${fmtTime(s.start)}] ${s.text}`).join('\n')
}

export function textToTranscript(text: string): Segment[] {
  const out: Segment[] = []
  let lastStart = 0
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const m = line.match(/^\[?\s*([\d:.,]+)\s*\]?\s*[-|–]?\s*(.*)$/)
    const t = m ? parseTime(m[1]) : null
    if (m && t !== null && m[2]) {
      out.push({ start: t, text: m[2].trim() })
      lastStart = t
    } else out.push({ start: lastStart, text: line })
  }
  for (let i = 0; i < out.length; i++) out[i].end = out[i + 1]?.start
  return out
}

const transcriptSchema = Schema.object({
  properties: {
    segments: Schema.array({
      items: Schema.object({
        properties: { start: Schema.number(), end: Schema.number(), text: Schema.string() },
      }),
    }),
  },
})

/** Gemini'ga yuborish mumkin bo'lgan eng katta audio (inline so'rov chegarasi ~20 MB) */
export const MAX_AI_AUDIO = 18 * 1024 * 1024

export async function transcribe(blob: Blob, duration: number): Promise<Segment[]> {
  if (blob.size > MAX_AI_AUDIO)
    throw new AiUserError(
      `Audio juda katta (${(blob.size / 1024 / 1024).toFixed(1)} MB). AI'ga 18 MB gacha yuborish mumkin — audioni qisqartiring yoki matnni qo'lda kiriting.`,
    )
  const part = await fileToPart(blob)
  const res = await generateJson<{ segments: Segment[] }>({
    schema: transcriptSchema,
    tier: 'smart',
    temperature: 0.1,
    system:
      "You are a precise English transcriber for language learners. Transcribe the audio verbatim (no paraphrasing, no summaries). Split into separate sentences. For each sentence give start and end time in SECONDS from the beginning of the audio (numbers, e.g. 12.4). Keep speaker words only; mark speaker changes with 'A:' / 'B:' prefixes only if there are several speakers.",
    prompt: [part, `Audio length: about ${Math.round(duration)} seconds. Return all sentences in order.`],
  })
  const segs = (res.segments ?? [])
    .filter((s) => s.text?.trim())
    .map((s) => ({ start: Math.max(0, Number(s.start) || 0), end: Number(s.end) || undefined, text: s.text.trim() }))
    .sort((a, b) => a.start - b.start)
  if (!segs.length) throw new AiUserError("AI matnni ajrata olmadi. Audio tozaligini tekshiring yoki matnni qo'lda kiriting.")
  return segs
}
