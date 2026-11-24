import { Link } from 'react-router'
import { BookA, BookOpenText, GraduationCap, Headphones, Presentation } from 'lucide-react'
import type { Lesson } from '@/types'

export interface LessonCounts {
  definitions?: number
  listening?: number
  presentation?: number
}

export function NoteBadge({ note }: { note: string | null }) {
  if (!note) return null
  const final = /final/i.test(note)
  return (
    <span
      className={`chip ${
        final
          ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
          : 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
      }`}
    >
      {note}
    </span>
  )
}

export function MiniTestBadges({ lesson }: { lesson: Lesson }) {
  const tests = [lesson.murphyMiniTest, lesson.readingMiniTest].filter(Boolean) as string[]
  if (!tests.length) return null
  return (
    <span className="chip bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" title="Mini test">
      ✓ {tests.join(' · ')}
    </span>
  )
}

export function unitRange(units: number[]): string {
  if (!units.length) return ''
  const parts: string[] = []
  let start = units[0]
  let prev = units[0]
  for (const u of [...units.slice(1), NaN]) {
    if (u === prev + 1) {
      prev = u
      continue
    }
    parts.push(start === prev ? `${start}` : `${start}–${prev}`)
    start = prev = u
  }
  return parts.join(', ')
}

function Count({ icon: Icon, n, label }: { icon: typeof BookA; n?: number; label: string }) {
  return (
    <span className={`flex items-center gap-1 ${n ? 'text-slate-700 dark:text-slate-300' : 'text-slate-400 dark:text-slate-600'}`} title={label}>
      <Icon size={14} />
      {n ?? 0}
    </span>
  )
}

export function LessonCard({ lesson, counts = {} }: { lesson: Lesson; counts?: LessonCounts }) {
  return (
    <Link
      to={`/lessons/${lesson.id}`}
      className="card group flex flex-col gap-3 p-4 transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md dark:hover:border-brand-700"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-brand-600 text-lg font-bold text-white shadow-sm shadow-brand-600/30">
            {lesson.number}
          </div>
          <div>
            <div className="font-semibold group-hover:text-brand-700 dark:group-hover:text-brand-300">
              {lesson.title}
              {lesson.topic && <span className="font-normal text-slate-500"> · {lesson.topic}</span>}
            </div>
            <div className="flex flex-wrap gap-1 pt-0.5">
              <NoteBadge note={lesson.note} />
              <MiniTestBadges lesson={lesson} />
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-2 text-sm">
        <div className="flex items-start gap-2">
          <GraduationCap size={16} className="mt-0.5 shrink-0 text-brand-500" />
          <span>
            {lesson.murphyUnits.length ? (
              <>
                Murphy <b>Units {unitRange(lesson.murphyUnits)}</b>
              </>
            ) : (
              <span className="text-slate-500">Murphy — takrorlash</span>
            )}
          </span>
        </div>
        <div className="flex items-start gap-2">
          <BookOpenText size={16} className="mt-0.5 shrink-0 text-amber-500" />
          {lesson.readingPassages.length ? (
            <ul className="space-y-0.5">
              {lesson.readingPassages.map((p) => (
                <li key={p} className="line-clamp-1">
                  {p}
                </li>
              ))}
            </ul>
          ) : (
            <span className="text-slate-500">Reading yo'q</span>
          )}
        </div>
      </div>

      <div className="mt-auto flex gap-4 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
        <Count icon={BookA} n={counts.definitions} label="Definitions" />
        <Count icon={Headphones} n={counts.listening} label="Listening" />
        <Count icon={Presentation} n={counts.presentation} label="Presentation" />
      </div>
    </Link>
  )
}
