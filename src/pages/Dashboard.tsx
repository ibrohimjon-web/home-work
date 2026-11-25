import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { BookA, ClipboardCheck, GraduationCap, Library, Search } from 'lucide-react'
import { useApp } from '@/context/AppProvider'
import { LessonCard } from '@/components/LessonCard'
import { PageHeader } from '@/components/PageHeader'
import { RecentPanel } from '@/components/RecentPanel'
import { useListening } from '@/services/listening'
import { usePresentations } from '@/services/presentations'
import { useDefinitions } from '@/services/definitions'
import { useDestinationWords } from '@/services/destination'
import { useTestResults } from '@/services/tests'

function Stat({ icon: Icon, label, value, to }: { icon: typeof BookA; label: string; value: string | number; to: string }) {
  return (
    <Link to={to} className="card flex items-center gap-3 p-4 transition hover:border-brand-300 dark:hover:border-brand-700">
      <div className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
        <Icon size={20} />
      </div>
      <div>
        <div className="text-xl font-semibold leading-tight">{value}</div>
        <div className="text-xs text-slate-500">{label}</div>
      </div>
    </Link>
  )
}

export default function Dashboard() {
  const { lessons } = useApp()
  const { items: defs } = useDefinitions()
  const { items: destWords } = useDestinationWords()
  const { items: tests } = useTestResults()
  const { items: audios } = useListening()
  const { items: presos } = usePresentations()
  const presCount = useMemo(() => {
    const m = new Map<number, number>()
    presos.forEach((p) => p.lesson && m.set(p.lesson, (m.get(p.lesson) ?? 0) + 1))
    return m
  }, [presos])
  const audioCount = useMemo(() => {
    const m = new Map<number, number>()
    audios.forEach((a) => a.lesson && m.set(a.lesson, (m.get(a.lesson) ?? 0) + 1))
    return m
  }, [audios])
  const avg = tests.length ? Math.round(tests.reduce((s, t) => s + t.percent, 0) / tests.length) : null
  const defCount = useMemo(() => {
    const m = new Map<number, number>()
    defs.forEach((d) => m.set(d.lesson, (m.get(d.lesson) ?? 0) + 1))
    return m
  }, [defs])
  const [q, setQ] = useState('')

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return lessons
    return lessons.filter(
      (l) =>
        String(l.number) === s ||
        l.title.toLowerCase().includes(s) ||
        (l.topic ?? '').toLowerCase().includes(s) ||
        l.readingPassages.some((p) => p.toLowerCase().includes(s)) ||
        l.murphyUnits.map(String).includes(s.replace(/^unit\s*/, '')),
    )
  }, [lessons, q])

  return (
    <div className="space-y-8">
      <PageHeader title="Bosh sahifa" subtitle="Level 4 · 25 ta lesson" />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={GraduationCap} label="Lessonlar" value={lessons.length || '—'} to="/" />
        <Stat icon={BookA} label="Definitions so'zlari" value={defs.length} to="/definitions" />
        <Stat icon={Library} label="Destination so'zlari" value={destWords.length || 1249} to="/destination" />
        <Stat icon={ClipboardCheck} label={avg !== null ? `Ishlangan testlar · o'rtacha ${avg}%` : 'Ishlangan testlar'} value={tests.length} to="/tests" />
      </section>

      <RecentPanel />

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Lessonlar</h2>
          <label className="relative w-full sm:w-72">
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
            <input
              className="input pl-9"
              placeholder="Qidirish: raqam, unit, reading…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((l) => (
            <LessonCard key={l.id} lesson={l} counts={{ definitions: defCount.get(l.number), listening: audioCount.get(l.number), presentation: presCount.get(l.number) }} />
          ))}
        </div>
        {lessons.length > 0 && filtered.length === 0 && (
          <p className="py-8 text-center text-sm text-slate-500">Hech narsa topilmadi.</p>
        )}
      </section>
    </div>
  )
}
