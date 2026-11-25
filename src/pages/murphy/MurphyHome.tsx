import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { CheckCircle2, FileText, MonitorPlay, Search } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { useApp } from '@/context/AppProvider'
import { useMurphyProgress, useMurphyUnits, useMurphyVideos, unitId } from '@/services/murphy'
import { VideosModal } from './VideosModal'

export default function MurphyHome() {
  const { lessons } = useApp()
  const { items: units, loading } = useMurphyUnits()
  const { items: progress } = useMurphyProgress()
  const { items: videos } = useMurphyVideos()
  const [params, setParams] = useSearchParams()
  const lessonFilter = Number(params.get('lesson')) || null
  const [q, setQ] = useState('')
  const [videosOpen, setVideosOpen] = useState(false)

  const byId = useMemo(() => new Map(units.map((u) => [u.unit, u])), [units])
  const prog = useMemo(() => new Map(progress.map((p) => [p.id, p])), [progress])
  const vidUnits = useMemo(() => new Set(videos.map((v) => v.unit).filter(Boolean)), [videos])

  const groups = useMemo(() => {
    const s = q.trim().toLowerCase()
    const unitMatch = (n: number) => !s || String(n) === s.replace(/^unit\s*/, '') || (byId.get(n)?.title.toLowerCase().includes(s) ?? false)
    const lessonGroups = lessons
      .filter((l) => (!lessonFilter || l.number === lessonFilter) && l.murphyUnits.length)
      .map((l) => ({ key: `L${l.number}`, label: `Lesson ${l.number}`, note: l.murphyMiniTest, units: l.murphyUnits.filter(unitMatch) }))
      .filter((g) => g.units.length)
    // Rejada yo'q, lekin import qilingan unitlar
    const planned = new Set(lessons.flatMap((l) => l.murphyUnits))
    const others = units.map((u) => u.unit).filter((n) => !planned.has(n) && unitMatch(n)).sort((a, b) => a - b)
    if (others.length && !lessonFilter) lessonGroups.push({ key: 'other', label: 'Boshqa unitlar', note: null, units: others })
    return lessonGroups
  }, [lessons, lessonFilter, q, byId, units])

  const done = progress.filter((p) => p.done).length
  const planCount = new Set(lessons.flatMap((l) => l.murphyUnits)).size

  return (
    <div className="space-y-6">
      <PageHeader
        title="Murphy"
        subtitle={`English Grammar in Use · ${units.length}/${planCount} unit tayyor · ${done} tasi tugatilgan`}
        actions={
          <>
            <button className="btn-outline" onClick={() => setVideosOpen(true)}>
              <MonitorPlay size={16} /> Videolar ({videos.length})
            </button>
            <Link to="/files?category=murphy" className="btn-outline">
              <FileText size={16} /> Kerakli fayllar
            </Link>
          </>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Unit raqami yoki mavzu…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select className="input sm:!w-52" value={lessonFilter ?? ''} onChange={(e) => setParams(e.target.value ? { lesson: e.target.value } : {})} aria-label="Lesson bo'yicha filtr">
          <option value="">Hamma lessonlar</option>
          {lessons
            .filter((l) => l.murphyUnits.length)
            .map((l) => (
              <option key={l.id} value={l.number}>
                Lesson {l.number}
              </option>
            ))}
        </select>
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-slate-500">Yuklanmoqda…</p>
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <section key={g.key} className="space-y-2">
              <h2 className="text-sm font-semibold text-slate-500">
                {g.label}
                {g.note && <span className="chip ml-2 bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">{g.note}</span>}
              </h2>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {g.units.map((n) => {
                  const u = byId.get(n)
                  const p = prog.get(unitId(n))
                  const res = p ? Object.values(p.results) : []
                  const score = res.length ? Math.round((res.reduce((s, r) => s + r.correct, 0) / res.reduce((s, r) => s + r.total, 0)) * 100) : null
                  return (
                    <Link
                      key={n}
                      to={`/murphy/unit/${n}`}
                      className={`card flex min-w-0 items-center gap-3 p-3 transition hover:border-brand-300 dark:hover:border-brand-700 ${u ? '' : 'opacity-60'}`}
                    >
                      <div className={`grid size-10 shrink-0 place-items-center rounded-xl text-sm font-bold text-white ${p?.done ? 'bg-emerald-500' : 'bg-brand-600'}`}>
                        {p?.done ? <CheckCircle2 size={20} /> : n}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold">{u ? u.title : `Unit ${n}`}</div>
                        <div className="flex gap-2 text-xs text-slate-500">
                          <span>Unit {n}</span>
                          {!u && <span className="text-amber-600">tayyorlanmoqda…</span>}
                          {u && <span>{u.exercises.length} mashq</span>}
                          {score !== null && <span className={score >= 80 ? 'text-emerald-600' : 'text-amber-600'}>{score}%</span>}
                          {vidUnits.has(n) && <MonitorPlay size={13} className="text-rose-500" />}
                        </div>
                      </div>
                    </Link>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      )}
      <VideosModal open={videosOpen} onClose={() => setVideosOpen(false)} />
    </div>
  )
}
