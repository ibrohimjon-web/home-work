import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { FileAudio, Headphones, Loader2, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { Modal } from '@/components/ui/Modal'
import { useApp } from '@/context/AppProvider'
import { useUi } from '@/context/UiProvider'
import { formatSize } from '@/services/files'
import { addListening, AUDIO_ACCEPT, deleteListening, fmtTime, updateListening, useListening, type ListeningItem } from '@/services/listening'
import { Loading } from '@/components/Loading'

export default function ListeningHome() {
  const [params, setParams] = useSearchParams()
  const lessonFilter = Number(params.get('lesson')) || null
  const { items, loading } = useListening()
  const { lessons } = useApp()
  const { confirm, toast } = useUi()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<ListeningItem | null>(null)

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return items
      .filter((i) => (!lessonFilter || i.lesson === lessonFilter) && (!s || i.title.toLowerCase().includes(s) || i.fileName.toLowerCase().includes(s)))
      .sort((a, b) => (a.lesson ?? 999) - (b.lesson ?? 999) || a.createdAt - b.createdAt)
  }, [items, q, lessonFilter])

  async function remove(i: ListeningItem) {
    const ok = await confirm({
      title: "Audioni o'chirish",
      message: (
        <>
          <b>{i.title}</b> va uning audio fayli hamda matni o'chirilsinmi? Bu amalni qaytarib bo'lmaydi.
        </>
      ),
      confirmText: "O'chirish",
      danger: true,
    })
    if (!ok) return
    await deleteListening(i)
    toast("O'chirildi")
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Listening"
        subtitle={`${items.length} ta audio`}
        actions={
          <button className="btn-primary" onClick={() => setAdding(true)}>
            <Plus size={16} /> Audio qo'shish
          </button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Qidirish…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select
          className="input sm:!w-52"
          value={lessonFilter ?? ''}
          onChange={(e) => setParams(e.target.value ? { lesson: e.target.value } : {})}
          aria-label="Lesson bo'yicha filtr"
        >
          <option value="">Hamma lessonlar</option>
          {lessons.map((l) => (
            <option key={l.id} value={l.number}>
              Lesson {l.number}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <Loading label="Audiolar yuklanmoqda…" />
      ) : list.length ? (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {list.map((i) => {
            const pct = i.duration ? Math.min(100, (i.lastPosition / i.duration) * 100) : 0
            return (
              <li key={i.id} className="card flex flex-col gap-3 p-4">
                <Link to={`/listening/${i.id}`} className="flex items-start gap-3">
                  <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-sky-500 text-white">
                    <Headphones size={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold hover:text-brand-600">{i.title}</div>
                    <div className="flex flex-wrap gap-x-2 text-xs text-slate-500">
                      {i.lesson && <span>Lesson {i.lesson}</span>}
                      <span>{fmtTime(i.duration)}</span>
                      <span>{formatSize(i.size)}</span>
                      <span className={i.transcript ? 'text-emerald-600' : ''}>{i.transcript ? '✓ matn bor' : 'matn yo‘q'}</span>
                    </div>
                  </div>
                </Link>
                <div className="flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className="h-full rounded-full bg-sky-500" style={{ width: `${pct}%` }} />
                  </div>
                  <button className="btn-ghost !p-1.5" onClick={() => setEditing(i)} title="Tahrirlash">
                    <Pencil size={15} />
                  </button>
                  <button className="btn-ghost !p-1.5 text-rose-600" onClick={() => remove(i)} title="O'chirish">
                    <Trash2 size={15} />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <div className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
          <Headphones size={40} className="text-sky-500" />
          <p className="font-medium">{items.length ? 'Topilmadi' : "Hali audio yo'q"}</p>
          <p className="max-w-md text-sm text-slate-500">mp3, m4a, wav yoki ogg faylni yuklang — keyin uni tezlikni o'zgartirib, qismlarini takrorlab tinglash va AI bilan matnga aylantirish mumkin.</p>
          <button className="btn-primary mt-2" onClick={() => setAdding(true)}>
            <Plus size={16} /> Audio qo'shish
          </button>
        </div>
      )}

      <AddModal
        open={adding}
        defaultLesson={lessonFilter}
        onClose={() => setAdding(false)}
        onAdded={(id) => {
          setAdding(false)
          navigate(`/listening/${id}`)
        }}
      />
      <EditModal item={editing} onClose={() => setEditing(null)} />
    </div>
  )
}

function AddModal({ open, defaultLesson, onClose, onAdded }: { open: boolean; defaultLesson: number | null; onClose: () => void; onAdded: (id: string) => void }) {
  const { toast } = useUi()
  const fileRef = useRef<HTMLInputElement>(null)
  const [title, setTitle] = useState('')
  const [lesson, setLesson] = useState<string>(defaultLesson ? String(defaultLesson) : '')
  const [file, setFile] = useState<File | null>(null)
  const [progress, setProgress] = useState<number | null>(null)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!file) return
    setProgress(0)
    try {
      const id = await addListening({ title, lesson: lesson ? Number(lesson) : null, file, onProgress: setProgress })
      toast('Audio yuklandi')
      setTitle('')
      setFile(null)
      onAdded(id)
    } catch (err) {
      toast('Yuklashda xato: ' + (err instanceof Error ? err.message : String(err)), 'error')
    } finally {
      setProgress(null)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => progress === null && onClose()}
      title="Audio qo'shish"
      footer={
        <>
          <button className="btn-ghost" onClick={onClose} disabled={progress !== null}>
            Bekor qilish
          </button>
          <button className="btn-primary" form="add-audio" disabled={!file || progress !== null}>
            {progress !== null ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
            {progress !== null ? `Yuklanmoqda… ${Math.round(progress * 100)}%` : 'Yuklash'}
          </button>
        </>
      }
    >
      <form id="add-audio" onSubmit={save} className="space-y-4 text-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_120px]">
          <label className="space-y-1">
            <span className="font-medium">Dars nomi</span>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="masalan: Unit 3 Listening — Holidays" />
          </label>
          <label className="space-y-1">
            <span className="font-medium">Lesson</span>
            <input type="number" min={1} className="input" value={lesson} onChange={(e) => setLesson(e.target.value)} placeholder="—" />
          </label>
        </div>
        <input
          ref={fileRef}
          type="file"
          hidden
          accept={AUDIO_ACCEPT}
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null
            setFile(f)
            if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, ''))
          }}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-300 px-4 py-8 text-slate-500 transition hover:border-brand-400 dark:border-slate-700"
        >
          <FileAudio size={28} />
          {file ? (
            <span className="font-medium text-slate-800 dark:text-slate-200">
              {file.name} · {formatSize(file.size)}
            </span>
          ) : (
            <span>Audio faylni tanlang (mp3, m4a, wav, ogg)</span>
          )}
        </button>
        {progress !== null && (
          <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${progress * 100}%` }} />
          </div>
        )}
      </form>
    </Modal>
  )
}

function EditModal({ item, onClose }: { item: ListeningItem | null; onClose: () => void }) {
  const { toast } = useUi()
  const [title, setTitle] = useState('')
  const [lesson, setLesson] = useState('')
  const [lastId, setLastId] = useState<string | null>(null)
  if (item && item.id !== lastId) {
    setLastId(item.id)
    setTitle(item.title)
    setLesson(item.lesson ? String(item.lesson) : '')
  }
  return (
    <Modal
      open={!!item}
      onClose={() => {
        setLastId(null)
        onClose()
      }}
      title="Tahrirlash"
      footer={
        <button
          className="btn-primary"
          onClick={async () => {
            if (!item) return
            await updateListening(item.id, { title: title.trim() || item.title, lesson: lesson ? Number(lesson) : null })
            toast('Saqlandi')
            setLastId(null)
            onClose()
          }}
        >
          Saqlash
        </button>
      }
    >
      <div className="grid gap-3 text-sm sm:grid-cols-[1fr_120px]">
        <label className="space-y-1">
          <span className="font-medium">Dars nomi</span>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="space-y-1">
          <span className="font-medium">Lesson</span>
          <input type="number" min={1} className="input" value={lesson} onChange={(e) => setLesson(e.target.value)} />
        </label>
      </div>
    </Modal>
  )
}
