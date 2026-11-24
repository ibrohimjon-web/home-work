import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { FileText, Loader2, X } from 'lucide-react'
import { PdfViewer } from './PdfViewer'
import { getFileBlob, useFiles, type FileCategory, type StoredFile } from '@/services/files'

/** Bitta faylni ko'rsatish: PDF / rasm / audio */
export function FileView({ file, page = 1, className = '' }: { file: StoredFile; page?: number; className?: string }) {
  const [blob, setBlob] = useState<Blob | null>(null)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    setBlob(null)
    setError(null)
    getFileBlob(file, (p) => alive && setProgress(p))
      .then((b) => alive && setBlob(b))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      alive = false
    }
  }, [file])

  useEffect(() => {
    if (!blob || file.type === 'application/pdf') return
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob, file.type])

  if (error) return <div className="p-6 text-sm text-rose-600">{error}</div>
  if (!blob)
    return (
      <div className="flex flex-col items-center justify-center gap-2 p-10 text-sm text-slate-500">
        <Loader2 size={20} className="animate-spin" />
        Yuklanmoqda… {Math.round(progress * 100)}%
      </div>
    )
  if (file.type === 'application/pdf') return <PdfViewer blob={blob} initialPage={page} className={className} />
  if (file.type.startsWith('image/')) return url ? <img src={url} alt={file.name} className="mx-auto max-h-full" /> : null
  if (file.type.startsWith('audio/')) return url ? <audio controls src={url} className="w-full" /> : null
  return url ? (
    <a className="btn-outline m-4" href={url} download={file.name}>
      Yuklab olish
    </a>
  ) : null
}

/**
 * Yon panel: shu kategoriyadagi fayllardan birini tanlab ko'rish (masalan Destination PDF'i so'zlar yonida).
 */
export function FilePanel({ category, onClose, page }: { category: FileCategory; onClose: () => void; page?: number }) {
  const { items, loading } = useFiles()
  const files = items.filter((f) => f.category === category && f.status === 'ready').sort((a, b) => a.createdAt - b.createdAt)
  const [selected, setSelected] = useState<string | null>(null)
  const current = files.find((f) => f.id === selected) ?? files[0]

  return (
    <div className="card flex h-full min-h-0 flex-col overflow-hidden">
      <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
        <FileText size={16} className="shrink-0 text-brand-500" />
        {files.length > 1 ? (
          <select className="input !py-1 text-sm" value={current?.id} onChange={(e) => setSelected(e.target.value)}>
            {files.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        ) : (
          <span className="truncate text-sm font-medium">{current?.name ?? 'Fayl'}</span>
        )}
        <button className="btn-ghost ml-auto !p-1.5" onClick={onClose} aria-label="Panelni yopish">
          <X size={18} />
        </button>
      </div>
      <div className="min-h-0 flex-1">
        {loading ? (
          <p className="p-6 text-sm text-slate-500">Yuklanmoqda…</p>
        ) : current ? (
          <FileView key={current.id} file={current} page={page} className="h-full" />
        ) : (
          <div className="p-6 text-sm text-slate-500">
            Bu bo'lim uchun fayl yuklanmagan.{' '}
            <Link to={`/files?category=${category}`} className="text-brand-600 hover:underline">
              Kerakli fayllar
            </Link>{' '}
            bo'limidan yuklang.
          </div>
        )}
      </div>
    </div>
  )
}
