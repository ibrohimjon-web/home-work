import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  FileText,
  Lightbulb,
  Loader2,
  MonitorPlay,
  Pencil,
  RefreshCw,
  Sparkles,
} from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { Markdown } from '@/components/Markdown'
import { FilePanel } from '@/components/FilePanel'
import { YouTubePlayer } from '@/components/YouTubePlayer'
import { ExerciseView } from '@/components/exercises/ExerciseView'
import { useApp } from '@/context/AppProvider'
import { useUi } from '@/context/UiProvider'
import { useDefinitions } from '@/services/definitions'
import { useDestinationWords } from '@/services/destination'
import { normalizeExercises } from '@/services/exerciseGen'
import {
  explainUnit,
  extraExercises,
  saveExerciseResult,
  saveExplanation,
  saveUnit,
  saveVideoPosition,
  setUnitDone,
  toExercise,
  unitId,
  useMurphyProgress,
  useMurphyUnits,
  useMurphyVideos,
} from '@/services/murphy'
import { setRecent } from '@/services/recent'
import { UnitEditor } from './UnitEditor'

export default function MurphyUnitPage() {
  const n = Number(useParams().n)
  const { lessons } = useApp()
  const { items: units, loading } = useMurphyUnits()
  const { items: progress } = useMurphyProgress()
  const { items: videos } = useMurphyVideos()
  const { items: defs } = useDefinitions()
  const { items: dest } = useDestinationWords()
  const { toast, confirm } = useUi()

  const u = units.find((x) => x.unit === n)
  const p = progress.find((x) => x.id === unitId(n))
  const unitVideos = useMemo(() => videos.filter((v) => v.unit === n).sort((a, b) => a.order - b.order), [videos, n])
  const [videoIdx, setVideoIdx] = useState(0)
  const video = unitVideos[videoIdx]
  const lesson = lessons.find((l) => l.murphyUnits.includes(n))

  const [pdfOpen, setPdfOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [explBusy, setExplBusy] = useState(false)
  const [extraBusy, setExtraBusy] = useState(false)
  const [showExpl, setShowExpl] = useState(true)

  useEffect(() => setVideoIdx(0), [n])

  useEffect(() => {
    if (!u) return
    void setRecent('murphy', { title: `Unit ${n}. ${u.title}`, subtitle: lesson ? `Lesson ${lesson.number}` : undefined, url: `/murphy/unit/${n}` }).catch(() => {})
  }, [u, n, lesson])

  // "Mening so'zlarim": avval shu lessonning Definitions so'zlari, keyin qolganlari, keyin Destination
  const myWords = useMemo(() => {
    const ws = [
      ...defs.filter((d) => d.lesson === lesson?.number).map((d) => d.word),
      ...defs.map((d) => d.word),
      ...dest.filter((w) => w.section === 'Topic vocabulary').map((w) => w.word),
    ]
    return [...new Set(ws.map((w) => w.trim()).filter(Boolean))].slice(0, 120)
  }, [defs, dest, lesson])

  const bookExercises = useMemo(() => (u ? u.exercises.map(toExercise) : []), [u])
  const extra = useMemo(() => (u?.extra ? normalizeExercises(u.extra) : []), [u?.extra])

  const onChecked = useCallback(
    (num: string) => (r: { correct: number; total: number }) => void saveExerciseResult(n, num, r.correct, r.total).catch(() => {}),
    [n],
  )

  async function explain() {
    if (!u) return
    if (u.explanation) {
      const ok = await confirm({ title: 'Qayta yaratish', message: 'Saqlangan tushuntirish yangisi bilan almashtiriladi.', confirmText: 'Qayta yaratish' })
      if (!ok) return
    }
    setExplBusy(true)
    try {
      const md = await explainUnit(u, myWords)
      await saveExplanation(n, md)
      setShowExpl(true)
      toast('Tushuntirish tayyor')
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setExplBusy(false)
    }
  }

  async function makeExtra() {
    if (!u) return
    setExtraBusy(true)
    try {
      const s = await extraExercises(u, myWords)
      await saveUnit(n, { extra: s })
      toast(`${s.exercises.length} ta qo'shimcha mashq tayyor`)
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setExtraBusy(false)
    }
  }

  if (loading) return <p className="py-10 text-center text-sm text-slate-500">Yuklanmoqda…</p>
  if (!u)
    return (
      <div className="space-y-4 py-10 text-center text-sm text-slate-500">
        <p>Unit {n} hali tayyorlanmagan.</p>
        <p>
          Kompyuterda <code>npm run murphy -- --units {n}</code> buyrug'ini ishga tushiring (README → Murphy).
        </p>
        <Link to="/murphy" className="text-brand-600 hover:underline">
          Murphy
        </Link>
      </div>
    )

  if (editing)
    return (
      <UnitEditor
        unit={u}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false)
          toast('Unit saqlandi')
        }}
      />
    )

  const prevU = n > 1 ? n - 1 : null
  const nextU = n < 145 ? n + 1 : null

  return (
    <div className={pdfOpen ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:gap-6' : ''}>
      <div className="min-w-0 space-y-6">
        <div className="flex items-center justify-between text-sm">
          <Link to={lesson ? `/murphy?lesson=${lesson.number}` : '/murphy'} className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
            <ArrowLeft size={16} /> Murphy{lesson ? ` · Lesson ${lesson.number}` : ''}
          </Link>
          <div className="flex gap-1">
            {prevU && (
              <Link to={`/murphy/unit/${prevU}`} className="btn-ghost !px-2 !py-1">
                <ArrowLeft size={14} /> {prevU}
              </Link>
            )}
            {nextU && (
              <Link to={`/murphy/unit/${nextU}`} className="btn-ghost !px-2 !py-1">
                {nextU} <ArrowRight size={14} />
              </Link>
            )}
          </div>
        </div>

        <PageHeader
          title={
            <span>
              <span className="text-brand-600 dark:text-brand-400">Unit {n}</span> {u.title}
            </span>
          }
          subtitle={`Kitob sahifalari ${u.bookPages[0]}–${u.bookPages[1]}${u.reviewed ? ' · ✓ tekshirilgan' : ''}`}
          actions={
            <>
              <button className={p?.done ? 'btn bg-emerald-600 text-white hover:bg-emerald-700' : 'btn-outline'} onClick={() => setUnitDone(n, !p?.done)}>
                {p?.done ? <CheckCircle2 size={16} /> : <Circle size={16} />} {p?.done ? 'Tugatildi' : 'Tugatdim'}
              </button>
              <button className={pdfOpen ? 'btn-primary' : 'btn-outline'} onClick={() => setPdfOpen((v) => !v)}>
                <FileText size={16} /> PDF sahifa
              </button>
              <button className="btn-ghost" onClick={() => setEditing(true)} title="Ko'rib chiqish va tuzatish">
                <Pencil size={16} />
              </button>
            </>
          }
        />

        {/* Video */}
        {video ? (
          <section className="space-y-2">
            <YouTubePlayer
              key={video.id}
              videoId={video.id}
              start={video.position > 5 && video.position < video.duration - 5 ? video.position : 0}
              onPersist={(t, d) => {
                void saveVideoPosition(video.id, t, d).catch(() => {})
                void setRecent('video', { title: video.title, subtitle: `Murphy Unit ${n}`, url: `/murphy/unit/${n}`, position: Math.round(t), duration: Math.round(d) }).catch(() => {})
              }}
            />
            {unitVideos.length > 1 && (
              <div className="flex flex-wrap gap-2">
                {unitVideos.map((v, i) => (
                  <button key={v.id} className={i === videoIdx ? 'btn-primary !py-1 text-xs' : 'btn-outline !py-1 text-xs'} onClick={() => setVideoIdx(i)}>
                    <MonitorPlay size={14} /> {i + 1}-video
                  </button>
                ))}
              </div>
            )}
            <p className="truncate text-xs text-slate-500">{video.title}</p>
          </section>
        ) : (
          <p className="card flex items-center gap-2 p-3 text-sm text-slate-500">
            <MonitorPlay size={16} /> Bu unitga video biriktirilmagan — Murphy → «Videolar» oynasidan qo'shing.
          </p>
        )}

        {/* AI tushuntirish */}
        <section className="card overflow-hidden border-amber-200 dark:border-amber-900/50">
          <div className="flex flex-wrap items-center gap-2 bg-amber-50 px-4 py-3 dark:bg-amber-500/10">
            <Lightbulb size={18} className="text-amber-500" />
            <h2 className="mr-auto font-semibold">Qoida o'zbekcha</h2>
            {u.explanation && (
              <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => setShowExpl((v) => !v)}>
                {showExpl ? 'Yig‘ish' : 'Ochish'}
              </button>
            )}
            <button className={u.explanation ? 'btn-ghost !px-2 !py-1 text-xs' : 'btn-primary !py-1.5'} onClick={explain} disabled={explBusy}>
              {explBusy ? <Loader2 size={16} className="animate-spin" /> : u.explanation ? <RefreshCw size={14} /> : <Sparkles size={16} />}
              {explBusy ? 'AI yozmoqda (≈1 daqiqa)…' : u.explanation ? 'Qayta yaratish' : 'Qoidani tushuntir'}
            </button>
          </div>
          {u.explanation && showExpl && (
            <div className="px-5 py-4">
              <Markdown text={u.explanation.markdown} />
            </div>
          )}
          {!u.explanation && !explBusy && (
            <p className="px-4 py-3 text-sm text-slate-500">AI shu unit qoidasini o'zbek tilida, jadval va misollar bilan (sizning so'zlaringiz bilan) tushuntirib beradi. Natija saqlanadi.</p>
          )}
        </section>

        {/* Kitobdagi tushuntirish */}
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <BookOpen size={18} className="text-brand-500" /> Tushuntirish (kitobdan)
          </h2>
          <article className="card divide-y divide-slate-100 dark:divide-slate-800">
            {u.sections.map((s) => (
              <div key={s.id} className="flex gap-4 p-4 sm:p-5">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-600 font-bold text-white">{s.id}</span>
                <div className="min-w-0 flex-1">
                  {s.title && <h3 className="mb-1 font-semibold">{s.title}</h3>}
                  <Markdown text={s.content} />
                </div>
              </div>
            ))}
          </article>
        </section>

        {/* Mashqlar */}
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Mashqlar</h2>
          {bookExercises.map((ex, i) => (
            <ExerciseView key={`${u.id}-${i}`} exercise={ex} index={i} onChecked={onChecked(u.exercises[i].number)} />
          ))}
        </section>

        {/* Qo'shimcha */}
        <section className="space-y-3">
          <div className="card flex flex-wrap items-center gap-3 p-4">
            <Sparkles size={20} className="text-amber-500" />
            <p className="min-w-0 flex-1 text-sm text-slate-600 dark:text-slate-400">
              {extra.length ? `AI tuzgan ${extra.length} ta qo'shimcha mashq (sizning so'zlaringiz bilan).` : "AI shu grammatika bo'yicha sizning so'zlaringiz bilan qo'shimcha mashq tuzadi."}
            </p>
            <button className={extra.length ? 'btn-outline' : 'btn-primary'} onClick={makeExtra} disabled={extraBusy}>
              {extraBusy ? <Loader2 size={16} className="animate-spin" /> : extra.length ? <RefreshCw size={16} /> : <Sparkles size={16} />}
              {extraBusy ? 'Tuzilmoqda…' : extra.length ? 'Qayta yaratish' : "Qo'shimcha mashq"}
            </button>
          </div>
          {extra.map((ex, i) => (
            <ExerciseView key={`x-${u.extra?.createdAt}-${i}`} exercise={ex} index={bookExercises.length + i} onChecked={onChecked(`AI-${i + 1}`)} />
          ))}
        </section>
      </div>

      {pdfOpen && (
        <>
          <aside className="sticky top-4 hidden h-[calc(100dvh-2rem)] lg:block">
            <FilePanel category="murphy" page={u.pdfPages[0]} onClose={() => setPdfOpen(false)} />
          </aside>
          <div className="fixed inset-0 z-40 bg-white p-2 lg:hidden dark:bg-slate-900">
            <FilePanel category="murphy" page={u.pdfPages[0]} onClose={() => setPdfOpen(false)} />
          </div>
        </>
      )}
    </div>
  )
}
