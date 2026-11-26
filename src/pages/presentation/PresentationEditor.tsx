import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  FileDown,
  Loader2,
  MessageSquareText,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { Highlighted, SlideView } from '@/components/presentation/SlideView'
import { Slideshow } from '@/components/presentation/Slideshow'
import { useUi } from '@/context/UiProvider'
import { useMyWords } from '@/hooks/useMyWords'
import { emptySlide, generatePresentation, updatePresentation, usePresentations, type Slide } from '@/services/presentations'
import { Loading } from '@/components/Loading'

type Mode = 'edit' | 'speech'

export default function PresentationEditor() {
  const { id } = useParams()
  const { items, loading } = usePresentations()
  const pres = items.find((p) => p.id === id)
  const { toast, confirm } = useUi()

  const [slides, setSlides] = useState<Slide[] | null>(null)
  const [topic, setTopic] = useState('')
  const [req, setReq] = useState('')
  const [sel, setSel] = useState(0)
  const [mode, setMode] = useState<Mode>('edit')
  const [show, setShow] = useState<number | null>(null)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [exporting, setExporting] = useState<string | null>(null)
  const myWords = useMyWords(pres?.lesson)
  const loadedFor = useRef<string | null>(null)

  // Birinchi yuklanishda Firestore'dan qoralamaga
  useEffect(() => {
    if (!pres || loadedFor.current === pres.id) return
    loadedFor.current = pres.id
    setSlides(pres.slides.length ? pres.slides : [emptySlide()])
    setTopic(pres.topic)
    setReq(pres.requirements)
  }, [pres])

  // Avtomatik saqlash (1.5 s jimlikdan keyin)
  useEffect(() => {
    if (!dirty || !pres || !slides) return
    const t = setTimeout(async () => {
      setSaving(true)
      try {
        await updatePresentation(pres.id, { slides, topic: topic.trim() || pres.topic, requirements: req })
        setDirty(false)
      } catch (e) {
        toast('Saqlab bo‘lmadi: ' + (e instanceof Error ? e.message : String(e)), 'error')
      } finally {
        setSaving(false)
      }
    }, 1500)
    return () => clearTimeout(t)
  }, [dirty, slides, topic, req, pres, toast])

  const change = (fn: (s: Slide[]) => Slide[]) => {
    setSlides((s) => (s ? fn(s) : s))
    setDirty(true)
  }
  const updSlide = (i: number, p: Partial<Slide>) => change((ss) => ss.map((s, k) => (k === i ? { ...s, ...p } : s)))
  const move = (i: number, d: number) =>
    change((ss) => {
      const j = i + d
      if (j < 0 || j >= ss.length) return ss
      const n = [...ss]
      ;[n[i], n[j]] = [n[j], n[i]]
      setSel(j)
      return n
    })

  async function regenerate() {
    if (!pres) return
    const ok = await confirm({ title: 'AI bilan qayta yaratish', message: "Hozirgi slaydlar AI tuzgan yangi slaydlar bilan almashtiriladi (qo'lda o'zgartirganlaringiz ham).", confirmText: 'Qayta yaratish' })
    if (!ok) return
    setAiBusy(true)
    try {
      const r = await generatePresentation(topic || pres.topic, req, myWords)
      await updatePresentation(pres.id, { ...r, topic: topic || pres.topic, requirements: req, source: 'ai' })
      setSlides(r.slides)
      setSel(0)
      setDirty(false)
      toast(`${r.slides.length} ta slayd tayyor`)
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setAiBusy(false)
    }
  }

  async function doExport(kind: 'pdf' | 'pptx') {
    if (!pres || !slides) return
    setExporting(kind)
    try {
      const m = await import('@/services/presentationExport')
      const data = { ...pres, slides, topic: topic || pres.topic }
      await (kind === 'pdf' ? m.exportPdf(data) : m.exportPptx(data))
    } catch (e) {
      toast('Eksportda xato: ' + (e instanceof Error ? e.message : String(e)), 'error')
    } finally {
      setExporting(null)
    }
  }

  if (loading) return <Loading label="Taqdimotlar yuklanmoqda…" />
  if (!pres || !slides)
    return (
      <p className="py-16 text-center text-slate-500">
        Taqdimot topilmadi.{' '}
        <Link className="text-brand-600" to="/presentation">
          Presentation
        </Link>
      </p>
    )

  const cur = slides[Math.min(sel, slides.length - 1)]

  return (
    <div className="space-y-5">
      <Link to={pres.lesson ? `/presentation?lesson=${pres.lesson}` : '/presentation'} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
        <ArrowLeft size={16} /> Presentation
      </Link>

      <PageHeader
        title={
          <input
            className="w-full rounded-lg bg-transparent px-1 outline-none hover:bg-slate-100 focus:bg-white focus:ring-2 focus:ring-brand-500/30 dark:hover:bg-slate-800 dark:focus:bg-slate-900"
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value)
              setDirty(true)
            }}
            aria-label="Mavzu"
          />
        }
        subtitle={
          <span className="flex items-center gap-2">
            {pres.lesson ? `Lesson ${pres.lesson} · ` : ''}
            {slides.length} slayd
            <span className="text-xs">
              {saving ? (
                <span className="flex items-center gap-1">
                  <Loader2 size={12} className="animate-spin" /> saqlanmoqda…
                </span>
              ) : dirty ? (
                'o‘zgarishlar saqlanmoqda…'
              ) : (
                <span className="flex items-center gap-1 text-emerald-600">
                  <Check size={12} /> saqlangan
                </span>
              )}
            </span>
          </span>
        }
        actions={
          <>
            <button className="btn-primary" onClick={() => setShow(sel)}>
              <Play size={16} /> Slayd-shou
            </button>
            <button className="btn-outline" onClick={() => doExport('pptx')} disabled={!!exporting}>
              {exporting === 'pptx' ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />} PPTX
            </button>
            <button className="btn-outline" onClick={() => doExport('pdf')} disabled={!!exporting}>
              {exporting === 'pdf' ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />} PDF
            </button>
          </>
        }
      />

      {/* Talablar */}
      <details className="card p-4 text-sm" open={!pres.slides.length || pres.source === 'manual'}>
        <summary className="cursor-pointer font-medium">Mavzuda nimalar so'raladi</summary>
        <textarea
          className="input mt-3"
          rows={4}
          value={req}
          onChange={(e) => {
            setReq(e.target.value)
            setDirty(true)
          }}
          placeholder="Savollar / talablar ro'yxati"
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button className="btn-outline" onClick={regenerate} disabled={aiBusy}>
            {aiBusy ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />}
            {aiBusy ? 'AI tuzmoqda (≈1 daqiqa)…' : 'AI bilan qayta yaratish'}
          </button>
          {pres.usedWords.length > 0 && (
            <p className="text-xs text-slate-500">
              Ishlatilgan so'zlaringiz: <span className="text-amber-700 dark:text-amber-400">{pres.usedWords.join(', ')}</span>
            </p>
          )}
        </div>
      </details>

      {/* Rejim */}
      <div className="flex gap-1 rounded-xl border border-slate-200 p-1 dark:border-slate-800">
        <button className={`btn flex-1 !py-1.5 ${mode === 'edit' ? 'bg-brand-600 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`} onClick={() => setMode('edit')}>
          <Pencil size={16} /> Slaydlar
        </button>
        <button className={`btn flex-1 !py-1.5 ${mode === 'speech' ? 'bg-brand-600 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`} onClick={() => setMode('speech')}>
          <MessageSquareText size={16} /> Nutq matni
        </button>
      </div>

      {mode === 'speech' ? (
        <article className="card space-y-8 px-5 py-6 sm:px-10">
          {slides.map((s, i) => (
            <section key={i} className="space-y-2">
              <h2 className="text-sm font-semibold tracking-wide text-brand-600 uppercase dark:text-brand-400">
                {i + 1}. {s.title.replace(/\*\*/g, '')}
              </h2>
              <p className="text-2xl leading-relaxed sm:text-[1.7rem]">
                <Highlighted text={s.notes || '—'} />
              </p>
            </section>
          ))}
        </article>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
          {/* Slaydlar ro'yxati */}
          <ol className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
            {slides.map((s, i) => (
              <li key={i} className="shrink-0 lg:shrink">
                <button
                  onClick={() => setSel(i)}
                  className={`flex w-44 items-start gap-2 rounded-xl border p-2 text-left text-sm transition lg:w-full ${
                    i === sel ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10' : 'border-slate-200 hover:border-brand-300 dark:border-slate-700'
                  }`}
                >
                  <span className="grid size-6 shrink-0 place-items-center rounded-md bg-slate-100 text-xs font-semibold dark:bg-slate-800">{i + 1}</span>
                  <span className="line-clamp-2">{s.title.replace(/\*\*/g, '') || <span className="text-slate-400">Sarlavhasiz</span>}</span>
                </button>
              </li>
            ))}
            <li className="shrink-0 lg:shrink">
              <button
                className="btn-outline h-full w-full !py-2 text-sm"
                onClick={() => {
                  change((ss) => [...ss.slice(0, sel + 1), emptySlide(), ...ss.slice(sel + 1)])
                  setSel(sel + 1)
                }}
              >
                <Plus size={16} /> Slayd
              </button>
            </li>
          </ol>

          {/* Tanlangan slayd */}
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-auto text-sm font-medium text-slate-500">
                {sel + 1}-slayd
              </span>
              <button className="btn-ghost !p-2" onClick={() => move(sel, -1)} disabled={sel === 0} title="Oldinga">
                <ArrowUp size={16} />
              </button>
              <button className="btn-ghost !p-2" onClick={() => move(sel, 1)} disabled={sel === slides.length - 1} title="Orqaga">
                <ArrowDown size={16} />
              </button>
              <button
                className="btn-ghost !p-2"
                title="Nusxa"
                onClick={() => {
                  change((ss) => [...ss.slice(0, sel + 1), { ...ss[sel], bullets: [...ss[sel].bullets] }, ...ss.slice(sel + 1)])
                  setSel(sel + 1)
                }}
              >
                <Copy size={16} />
              </button>
              <button
                className="btn-ghost !p-2 text-rose-600"
                title="Slaydni o'chirish"
                disabled={slides.length <= 1}
                onClick={async () => {
                  if (!(await confirm({ title: "Slaydni o'chirish", message: `${sel + 1}-slayd o'chirilsinmi?`, confirmText: "O'chirish", danger: true }))) return
                  change((ss) => ss.filter((_, k) => k !== sel))
                  setSel(Math.max(0, sel - 1))
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <div className="space-y-3 text-sm">
                <label className="block space-y-1">
                  <span className="font-medium">Sarlavha</span>
                  <input className="input" value={cur.title} onChange={(e) => updSlide(sel, { title: e.target.value })} />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">Bandlar (har qatorda bittasi)</span>
                  <textarea
                    className="input"
                    rows={6}
                    value={cur.bullets.join('\n')}
                    onChange={(e) => updSlide(sel, { bullets: e.target.value.split('\n') })}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">So'zlash matni (speaker notes)</span>
                  <textarea className="input" rows={7} value={cur.notes} onChange={(e) => updSlide(sel, { notes: e.target.value })} />
                </label>
                <p className="text-xs text-slate-500">
                  <code>**so'z**</code> — sizning so'zingiz sifatida ajratib ko'rsatiladi.
                </p>
              </div>
              <div className="space-y-2">
                <SlideView slide={cur} index={sel} total={slides.length} />
                <button className="btn-ghost w-full !py-1.5 text-sm" onClick={() => setShow(sel)}>
                  <Play size={14} /> Shu slayddan boshlash
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {show !== null && <Slideshow slides={slides} start={show} onClose={() => setShow(null)} />}
    </div>
  )
}
