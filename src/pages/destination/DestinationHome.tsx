import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { FileText, Search } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { useDestinationUnits, useDestinationWords, unitTitle, sortWords } from '@/services/destination'

export default function DestinationHome() {
  const { items: units, loading } = useDestinationUnits()
  const { items: words } = useDestinationWords()
  const [q, setQ] = useState('')

  const stats = useMemo(() => {
    const m = new Map<number, { total: number; learned: number }>()
    for (const w of words) {
      const s = m.get(w.unit) ?? { total: 0, learned: 0 }
      s.total++
      if (w.learned) s.learned++
      m.set(w.unit, s)
    }
    return m
  }, [words])

  const results = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return []
    return sortWords(words.filter((w) => w.word.toLowerCase().includes(s) || w.translation.toLowerCase().includes(s))).slice(0, 60)
  }, [words, q])

  const sorted = [...units].sort((a, b) => a.unit - b.unit)
  const learnedAll = words.filter((w) => w.learned).length

  return (
    <div className="space-y-6">
      <PageHeader
        title="Destination B1"
        subtitle={`${units.length} ta unit · ${words.length} ta so'z · ${learnedAll} tasi o'rganilgan`}
        actions={
          <Link to="/files?category=destination" className="btn-outline">
            <FileText size={16} /> Asl PDF
          </Link>
        }
      />

      <label className="relative block">
        <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
        <input className="input pl-9" placeholder="Hamma unitlardan so'z yoki tarjima qidirish…" value={q} onChange={(e) => setQ(e.target.value)} />
      </label>

      {q.trim() ? (
        <ul className="card divide-y divide-slate-100 dark:divide-slate-800">
          {results.map((w) => (
            <li key={w.id}>
              <Link to={`/destination/unit/${w.unit}?word=${w.id}`} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <span className="font-semibold">{w.word}</span>
                <span className="min-w-0 flex-1 truncate text-slate-500">{w.translation}</span>
                <span className="chip bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400">Unit {w.unit}</span>
              </Link>
            </li>
          ))}
          {!results.length && <li className="p-6 text-center text-sm text-slate-500">Topilmadi.</li>}
        </ul>
      ) : loading ? (
        <p className="py-10 text-center text-sm text-slate-500">Yuklanmoqda…</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {sorted.map((u) => {
            const s = stats.get(u.unit) ?? { total: 0, learned: 0 }
            const pct = s.total ? Math.round((s.learned / s.total) * 100) : 0
            return (
              <Link key={u.id} to={`/destination/unit/${u.unit}`} className="card group flex flex-col gap-3 p-4 transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md dark:hover:border-brand-700">
                <div className="flex items-center gap-3">
                  <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-amber-500 text-lg font-bold text-white">{u.unit}</div>
                  <div className="min-w-0">
                    <div className="truncate font-semibold group-hover:text-brand-700 dark:group-hover:text-brand-300">{unitTitle(u.title)}</div>
                    <div className="text-xs text-slate-500">{s.total} ta so'z</div>
                  </div>
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>O'rganildi</span>
                    <span>
                      {s.learned}/{s.total}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {u.lessons.length ? (
                    u.lessons.map((l) => (
                      <span key={l} className="chip bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                        Lesson {l}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-400">Lessonga biriktirilmagan</span>
                  )}
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
