import { Link } from 'react-router'
import { BookOpenText, GraduationCap, Headphones, Library, PlayCircle, MonitorPlay } from 'lucide-react'
import { useRecent, type RecentKind } from '@/services/recent'
import { fmtTime } from '@/services/listening'

const ICONS: Record<RecentKind, typeof Headphones> = {
  listening: Headphones,
  video: MonitorPlay,
  murphy: GraduationCap,
  reading: BookOpenText,
  destination: Library,
}
const LABELS: Record<RecentKind, string> = {
  listening: 'Audio',
  video: 'Video',
  murphy: 'Murphy unit',
  reading: 'Reading',
  destination: 'Destination',
}

/** Bosh sahifadagi "Davom ettirish" — oxirgi ochilgan audio/video/unit */
export function RecentPanel() {
  const { items } = useRecent()
  const list = [...items].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 4)
  if (!list.length)
    return (
      <section className="card flex items-center gap-3 p-4 text-sm text-slate-500">
        <PlayCircle size={20} className="shrink-0 text-brand-500" />
        Davom ettirish: oxirgi ochilgan audio, video va unitlar shu yerda chiqadi.
      </section>
    )
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Davom ettirish</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {list.map((r) => {
          const Icon = ICONS[r.id] ?? PlayCircle
          const pct = r.duration && r.position ? Math.min(100, (r.position / r.duration) * 100) : null
          return (
            <Link key={r.id} to={r.url} className="card flex flex-col gap-2 p-4 transition hover:border-brand-300 dark:hover:border-brand-700">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Icon size={14} /> {LABELS[r.id]}
                {r.position !== undefined && r.duration ? <span className="ml-auto tabular-nums">{fmtTime(r.position)} / {fmtTime(r.duration)}</span> : null}
              </div>
              <div className="line-clamp-2 font-medium">{r.title}</div>
              {r.subtitle && <div className="text-xs text-slate-500">{r.subtitle}</div>}
              {pct !== null && (
                <div className="mt-auto h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className="h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
                </div>
              )}
            </Link>
          )
        })}
      </div>
    </section>
  )
}
