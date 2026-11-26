import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Loader2, Pencil, Plus, Presentation as PresIcon, Search, Sparkles, Trash2 } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { Modal } from '@/components/ui/Modal'
import { useApp } from '@/context/AppProvider'
import { useUi } from '@/context/UiProvider'
import { useMyWords } from '@/hooks/useMyWords'
import { createPresentation, deletePresentation, generatePresentation, usePresentations, type Presentation } from '@/services/presentations'
import { Loading } from '@/components/Loading'

export default function PresentationHome() {
  const [params, setParams] = useSearchParams()
  const lessonFilter = Number(params.get('lesson')) || null
  const { items, loading } = usePresentations()
  const { lessons } = useApp()
  const { confirm, toast } = useUi()
  const [q, setQ] = useState('')
  const [creating, setCreating] = useState(false)

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return items
      .filter((p) => (!lessonFilter || p.lesson === lessonFilter) && (!s || p.topic.toLowerCase().includes(s) || p.requirements.toLowerCase().includes(s)))
      .sort((a, b) => b.updatedAt - a.updatedAt)
  }, [items, q, lessonFilter])

  async function remove(p: Presentation) {
    const ok = await confirm({ title: "Taqdimotni o'chirish", message: <><b>{p.topic}</b> taqdimoti o'chirilsinmi? Bu amalni qaytarib bo'lmaydi.</>, confirmText: "O'chirish", danger: true })
    if (!ok) return
    await deletePresentation(p.id)
    toast("O'chirildi")
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Presentation"
        subtitle={`${items.length} ta taqdimot`}
        actions={
          <button className="btn-primary" onClick={() => setCreating(true)}>
            <Plus size={16} /> Yangi taqdimot
          </button>
        }
      />
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Qidirish…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select className="input sm:!w-52" value={lessonFilter ?? ''} onChange={(e) => setParams(e.target.value ? { lesson: e.target.value } : {})} aria-label="Lesson bo'yicha filtr">
          <option value="">Hamma lessonlar</option>
          {lessons.map((l) => (
            <option key={l.id} value={l.number}>
              Lesson {l.number}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <Loading label="Taqdimotlar yuklanmoqda…" />
      ) : list.length ? (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((p) => (
            <li key={p.id} className="card flex flex-col gap-3 p-4">
              <Link to={`/presentation/${p.id}`} className="flex items-start gap-3">
                <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-violet-500 text-white">
                  <PresIcon size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 font-semibold hover:text-brand-600">{p.topic}</div>
                  <div className="text-xs text-slate-500">
                    {p.lesson ? `Lesson ${p.lesson} · ` : ''}
                    {p.slides.length} slayd · {p.source === 'ai' ? 'AI' : "qo'lda"}
                    {p.usedWords.length ? ` · ${p.usedWords.length} ta so'zim` : ''}
                  </div>
                </div>
              </Link>
              <div className="mt-auto flex justify-end gap-1">
                <Link to={`/presentation/${p.id}`} className="btn-ghost !p-1.5" title="Ochish">
                  <Pencil size={15} />
                </Link>
                <button className="btn-ghost !p-1.5 text-rose-600" onClick={() => remove(p)} title="O'chirish">
                  <Trash2 size={15} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
          <PresIcon size={40} className="text-violet-500" />
          <p className="font-medium">{items.length ? 'Topilmadi' : "Hali taqdimot yo'q"}</p>
          <p className="max-w-md text-sm text-slate-500">Mavzu va undagi savollarni yozing — AI slaydlar va so'zlash matnini sizning so'zlaringiz bilan tuzib beradi.</p>
          <button className="btn-primary mt-2" onClick={() => setCreating(true)}>
            <Plus size={16} /> Yangi taqdimot
          </button>
        </div>
      )}
      <CreateModal open={creating} defaultLesson={lessonFilter} onClose={() => setCreating(false)} />
    </div>
  )
}

function CreateModal({ open, defaultLesson, onClose }: { open: boolean; defaultLesson: number | null; onClose: () => void }) {
  const navigate = useNavigate()
  const { toast } = useUi()
  const [topic, setTopic] = useState('')
  const [lesson, setLesson] = useState(defaultLesson ? String(defaultLesson) : '')
  const [req, setReq] = useState('')
  const [busy, setBusy] = useState<'ai' | 'manual' | null>(null)
  const myWords = useMyWords(lesson ? Number(lesson) : null)

  async function create(mode: 'ai' | 'manual') {
    if (!topic.trim()) return toast('Mavzuni yozing', 'error')
    setBusy(mode)
    try {
      const base = { topic: topic.trim(), lesson: lesson ? Number(lesson) : null, requirements: req.trim() }
      const id =
        mode === 'ai'
          ? await createPresentation({ ...base, ...(await generatePresentation(base.topic, base.requirements, myWords)), source: 'ai' })
          : await createPresentation(base)
      setTopic('')
      setReq('')
      onClose()
      navigate(`/presentation/${id}`)
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title="Yangi taqdimot"
      size="lg"
      footer={
        <>
          <button className="btn-ghost" onClick={() => create('manual')} disabled={!!busy}>
            {busy === 'manual' && <Loader2 size={16} className="animate-spin" />} Qo'lda boshlash
          </button>
          <button className="btn-primary" onClick={() => create('ai')} disabled={!!busy}>
            {busy === 'ai' ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
            {busy === 'ai' ? 'AI tuzmoqda (≈1 daqiqa)…' : 'AI bilan yaratish'}
          </button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_110px]">
          <label className="space-y-1">
            <span className="font-medium">Mavzu</span>
            <input className="input" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="masalan: My favourite place in Uzbekistan" autoFocus />
          </label>
          <label className="space-y-1">
            <span className="font-medium">Lesson</span>
            <input type="number" min={1} className="input" value={lesson} onChange={(e) => setLesson(e.target.value)} placeholder="—" />
          </label>
        </div>
        <label className="block space-y-1">
          <span className="font-medium">Nimalar so'raladi (savollar / talablar)</span>
          <textarea
            className="input"
            rows={6}
            value={req}
            onChange={(e) => setReq(e.target.value)}
            placeholder={'- Where is it and how can you get there?\n- What can people do there?\n- Why do you like it?\n- Would you recommend it? Why?'}
          />
        </label>
        <p className="text-xs text-slate-500">
          AI imkon qadar sizning {myWords.length} ta so'zingizdan foydalanadi{lesson ? ` (avval Lesson ${lesson} so'zlari)` : ''} va ularni ajratib ko'rsatadi.
        </p>
      </div>
    </Modal>
  )
}
