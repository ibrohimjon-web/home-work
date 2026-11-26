import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { BookOpenText, CheckCircle2, Image as ImageIcon, ListChecks, Search } from 'lucide-react'
import { Loading } from '@/components/Loading'
import { PageHeader } from '@/components/PageHeader'
import { useApp } from '@/context/AppProvider'
import { useReadings, readingId } from '@/services/reading'

export default function ReadingHome() {
  const { lessons } = useApp()
  const { items, loading } = useReadings()
  const [params, setParams] = useSearchParams()
  const lessonFilter = Number(params.get('lesson')) || null
  const [q, setQ] = useState('')

  const byId = useMemo(() => new Map(items.map((r) => [r.id, r])), [items])
  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return lessons
      .filter((l) => !lessonFilter || l.number === lessonFilter)
      .map((l) => ({
        lesson: l,
        passages: l.readingPassages
          .map((title, i) => ({ title, index: i + 1, doc: byId.get(readingId(l.number, i + 1)) }))
          .filter((p) => !s || p.title.toLowerCase().includes(s)),
      }))
      .filter((g) => g.passages.length)
  }, [lessons, lessonFilter, q, byId])

  const total = lessons.reduce((s, l) => s + l.readingPassages.length, 0)
  const done = items.filter((r) => r.content).length

  return (
    <div className="space-y-6">
      <PageHeader title="Reading" subtitle={`${total} ta matn · ${done} tasi matnga aylantirilgan`} />

      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Matn nomi bo'yicha qidirish…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select className="input sm:!w-52" value={lessonFilter ?? ''} onChange={(e) => setParams(e.target.value ? { lesson: e.target.value } : {})} aria-label="Lesson bo'yicha filtr">
          <option value="">Hamma lessonlar</option>
          {lessons
            .filter((l) => l.readingPassages.length)
            .map((l) => (
              <option key={l.id} value={l.number}>
                Lesson {l.number}
              </option>
            ))}
        </select>
      </div>

      {loading ? (
        <Loading label="Reading matnlari yuklanmoqda…" />
      ) : (
      <div className="space-y-6">
        {list.map(({ lesson, passages }) => (
          <section key={lesson.id} className="space-y-2">
            <h2 className="text-sm font-semibold text-slate-500">
              Lesson {lesson.number}
              {lesson.readingMiniTest && <span className="ml-2 chip bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">{lesson.readingMiniTest}</span>}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {passages.map((p) => (
                <Link
                  key={p.index}
                  to={`/reading/${lesson.number}/${p.index}`}
                  className="card flex gap-3 p-4 transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md dark:hover:border-brand-700"
                >
                  <div className={`grid size-11 shrink-0 place-items-center rounded-xl text-white ${p.doc?.content ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'}`}>
                    <BookOpenText size={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 font-semibold">{p.title}</div>
                    <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-500">
                      <span className="flex items-center gap-1">
                        <ImageIcon size={12} /> {p.doc?.pages.length ?? 0} rasm
                      </span>
                      {p.doc?.content && (
                        <span className="flex items-center gap-1 text-emerald-600">
                          <CheckCircle2 size={12} /> matn
                        </span>
                      )}
                      {p.doc?.exercises && (
                        <span className="flex items-center gap-1">
                          <ListChecks size={12} /> {p.doc.exercises.exercises.length} mashq
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ))}
        {!list.length && <p className="py-10 text-center text-sm text-slate-500">Topilmadi.</p>}
      </div>
      )}
    </div>
  )
}
