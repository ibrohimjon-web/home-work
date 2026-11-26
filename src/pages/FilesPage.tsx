import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Eye, FileAudio, FileImage, FileText, Pencil, Trash2, Upload, X } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { FileView } from '@/components/FilePanel'
import { Modal } from '@/components/ui/Modal'
import { useUi } from '@/context/UiProvider'
import {
  CATEGORY_LABELS,
  deleteFile,
  formatSize,
  renameFile,
  uploadFile,
  useFiles,
  type FileCategory,
  type StoredFile,
} from '@/services/files'
import { Loading } from '@/components/Loading'

const CATS = Object.keys(CATEGORY_LABELS) as FileCategory[]

function Icon({ type }: { type: string }) {
  const I = type.startsWith('audio/') ? FileAudio : type.startsWith('image/') ? FileImage : FileText
  return <I size={20} className="shrink-0 text-brand-500" />
}

export default function FilesPage() {
  const [params, setParams] = useSearchParams()
  const filter = (params.get('category') as FileCategory | null) ?? null
  const { items, loading } = useFiles()
  const { confirm, toast } = useUi()
  const inputRef = useRef<HTMLInputElement>(null)
  const [category, setCategory] = useState<FileCategory>(filter ?? 'murphy')
  const [uploads, setUploads] = useState<Array<{ name: string; progress: number }>>([])
  const [viewing, setViewing] = useState<StoredFile | null>(null)
  const [editing, setEditing] = useState<StoredFile | null>(null)

  const files = items
    .filter((f) => !filter || f.category === filter)
    .sort((a, b) => b.createdAt - a.createdAt)

  async function onPick(list: FileList) {
    const arr = [...list]
    setUploads(arr.map((f) => ({ name: f.name, progress: 0 })))
    for (let i = 0; i < arr.length; i++) {
      try {
        await uploadFile(arr[i], {
          category,
          onProgress: (p) => setUploads((u) => u.map((x, k) => (k === i ? { ...x, progress: p } : x))),
        })
      } catch (e) {
        toast(`${arr[i].name}: ` + (e instanceof Error ? e.message : String(e)), 'error')
      }
    }
    setUploads([])
    toast(`${arr.length} ta fayl yuklandi`)
    if (inputRef.current) inputRef.current.value = ''
  }

  async function remove(f: StoredFile) {
    const ok = await confirm({
      title: "Faylni o'chirish",
      message: (
        <>
          <b>{f.name}</b> ({formatSize(f.size)}) o'chirilsinmi? Bu amalni qaytarib bo'lmaydi.
        </>
      ),
      confirmText: "O'chirish",
      danger: true,
    })
    if (!ok) return
    await deleteFile(f)
    toast("Fayl o'chirildi")
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Kerakli fayllar" subtitle="Kitob PDF'lari va boshqa fayllar. Ilova ichida ochiladi." />

      <section className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
        <label className="space-y-1.5 sm:w-56">
          <span className="text-sm font-medium">Bo'lim</span>
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value as FileCategory)}>
            {CATS.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </label>
        <input ref={inputRef} type="file" multiple hidden accept=".pdf,image/*,audio/*" onChange={(e) => e.target.files?.length && onPick(e.target.files)} />
        <button className="btn-primary" onClick={() => inputRef.current?.click()} disabled={uploads.length > 0}>
          <Upload size={16} /> Fayl yuklash
        </button>
        <p className="text-xs text-slate-500 sm:ml-auto sm:max-w-xs">PDF, rasm yoki audio. Katta fayllar (masalan Murphy, 30 MB) bir necha daqiqa yuklanadi.</p>
      </section>

      {uploads.length > 0 && (
        <section className="card space-y-3 p-4">
          {uploads.map((u) => (
            <div key={u.name} className="space-y-1 text-sm">
              <div className="flex justify-between">
                <span className="truncate">{u.name}</span>
                <span className="text-slate-500">{Math.round(u.progress * 100)}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${u.progress * 100}%` }} />
              </div>
            </div>
          ))}
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        <button className={`chip !px-3 !py-1 ${!filter ? 'bg-brand-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`} onClick={() => setParams({})}>
          Hammasi
        </button>
        {CATS.map((c) => (
          <button
            key={c}
            className={`chip !px-3 !py-1 ${filter === c ? 'bg-brand-600 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}
            onClick={() => {
              setParams({ category: c })
              setCategory(c)
            }}
          >
            {CATEGORY_LABELS[c]}
          </button>
        ))}
      </div>

      {loading ? (
        <Loading label="Fayllar yuklanmoqda…" />
      ) : files.length ? (
        <ul className="card divide-y divide-slate-100 dark:divide-slate-800">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-4 py-3">
              <Icon type={f.type} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{f.name}</div>
                <div className="text-xs text-slate-500">
                  {CATEGORY_LABELS[f.category]} · {formatSize(f.size)}
                  {f.status === 'uploading' && <span className="ml-1 text-amber-600">· yuklanish tugamagan</span>}
                </div>
              </div>
              <button className="btn-ghost !p-2" onClick={() => setViewing(f)} disabled={f.status !== 'ready'} title="Ochish">
                <Eye size={18} />
              </button>
              <button className="btn-ghost !p-2" onClick={() => setEditing(f)} title="Nomini o'zgartirish">
                <Pencil size={16} />
              </button>
              <button className="btn-ghost !p-2 text-rose-600" onClick={() => remove(f)} title="O'chirish">
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="card p-8 text-center text-sm text-slate-500">Hali fayl yo'q.</p>
      )}

      {viewing && (
        <div className="fixed inset-0 z-50 flex flex-col bg-white dark:bg-slate-900">
          <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-2 dark:border-slate-800">
            <Icon type={viewing.type} />
            <span className="truncate font-medium">{viewing.name}</span>
            <button className="btn-ghost ml-auto !p-2" onClick={() => setViewing(null)} aria-label="Yopish">
              <X size={20} />
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <FileView file={viewing} className="h-full" />
          </div>
        </div>
      )}

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title="Faylni tahrirlash"
        footer={
          <>
            <button className="btn-ghost" onClick={() => setEditing(null)}>
              Bekor qilish
            </button>
            <button
              className="btn-primary"
              onClick={async () => {
                if (!editing) return
                await renameFile(editing.id, editing.name.trim() || 'fayl', editing.category)
                setEditing(null)
                toast('Saqlandi')
              }}
            >
              Saqlash
            </button>
          </>
        }
      >
        {editing && (
          <div className="space-y-3 text-sm">
            <label className="block space-y-1">
              <span className="font-medium">Nomi</span>
              <input className="input" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            </label>
            <label className="block space-y-1">
              <span className="font-medium">Bo'lim</span>
              <select className="input" value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value as FileCategory })}>
                {CATS.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </Modal>
    </div>
  )
}
