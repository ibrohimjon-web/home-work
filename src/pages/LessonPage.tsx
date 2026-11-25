import { Link, useParams } from 'react-router'
import { ArrowLeft, BookA, BookOpenText, GraduationCap, Headphones, Library, Presentation } from 'lucide-react'
import type { ReactNode } from 'react'
import { useApp } from '@/context/AppProvider'
import { MiniTestBadges, NoteBadge, unitRange } from '@/components/LessonCard'
import { PageHeader } from '@/components/PageHeader'
import { useDefinitions } from '@/services/definitions'
import { fmtTime, useListening } from '@/services/listening'
import { usePresentations } from '@/services/presentations'

function Block({ icon: Icon, title, to, children }: { icon: typeof BookA; title: string; to: string; children: ReactNode }) {
  return (
    <section className="card p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-semibold">
          <Icon size={18} className="text-brand-500" />
          {title}
        </h2>
        <Link to={to} className="text-sm text-brand-600 hover:underline dark:text-brand-400">
          Bo'limga o'tish →
        </Link>
      </div>
      <div className="text-sm">{children}</div>
    </section>
  )
}

export default function LessonPage() {
  const { id } = useParams()
  const { lessons } = useApp()
  const lesson = lessons.find((l) => l.id === id)
  const { items: allDefs } = useDefinitions()
  const defs = allDefs.filter((d) => d.lesson === lesson?.number)
  const { items: allAudio } = useListening()
  const audios = allAudio.filter((a) => a.lesson === lesson?.number)
  const { items: allPres } = usePresentations()
  const presos = allPres.filter((p) => p.lesson === lesson?.number)

  if (!lesson)
    return (
      <div className="py-16 text-center text-slate-500">
        {lessons.length ? 'Lesson topilmadi.' : 'Yuklanmoqda…'}{' '}
        <Link to="/" className="text-brand-600">
          Bosh sahifa
        </Link>
      </div>
    )

  const q = `?lesson=${lesson.number}`
  return (
    <div className="space-y-6">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
        <ArrowLeft size={16} /> Lessonlar
      </Link>
      <PageHeader
        title={lesson.topic ? `${lesson.title} · ${lesson.topic}` : lesson.title}
        subtitle={
          <span className="flex flex-wrap gap-1.5">
            <NoteBadge note={lesson.note} />
            <MiniTestBadges lesson={lesson} />
          </span>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Block icon={GraduationCap} title="Murphy" to={`/murphy${q}`}>
          {lesson.murphyUnits.length ? (
            <>
              <p className="mb-3 text-slate-500">Units {unitRange(lesson.murphyUnits)}</p>
              <div className="flex flex-wrap gap-2">
                {lesson.murphyUnits.map((u) => (
                  <Link key={u} to={`/murphy/unit/${u}`} className="btn-outline !px-3 !py-1.5">
                    Unit {u}
                  </Link>
                ))}
              </div>
            </>
          ) : (
            <p className="text-slate-500">Bu lesson — Murphy bo'yicha takrorlash (REVISION).</p>
          )}
        </Block>

        <Block icon={BookOpenText} title="Reading" to={`/reading${q}`}>
          {lesson.readingPassages.length ? (
            <ol className="list-decimal space-y-1 pl-5">
              {lesson.readingPassages.map((p, i) => (
                <li key={p}>
                  <Link to={`/reading/${lesson.number}/${i + 1}`} className="hover:text-brand-600 hover:underline">
                    {p}
                  </Link>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-slate-500">Bu lessonda reading matni yo'q.</p>
          )}
        </Block>

        <Block icon={BookA} title={`Definitions (${defs.length})`} to={`/definitions${q}`}>
          {defs.length ? (
            <p className="line-clamp-3">{defs.map((d) => d.word).join(' · ')}</p>
          ) : (
            <p className="text-slate-500">
              Hali so'z qo'shilmagan.{' '}
              <Link className="text-brand-600 hover:underline" to={`/definitions/add?lesson=${lesson.number}`}>
                Qo'shish
              </Link>
            </p>
          )}
        </Block>

        <Block icon={Headphones} title={`Listening (${audios.length})`} to={`/listening${q}`}>
          {audios.length ? (
            <ul className="space-y-1">
              {audios.map((a) => (
                <li key={a.id}>
                  <Link to={`/listening/${a.id}`} className="flex justify-between gap-2 hover:text-brand-600">
                    <span className="truncate">{a.title}</span>
                    <span className="shrink-0 text-xs text-slate-500">{fmtTime(a.duration)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-500">Hali audio yuklanmagan.</p>
          )}
        </Block>

        <Block icon={Presentation} title={`Presentation (${presos.length})`} to={`/presentation${q}`}>
          {presos.length ? (
            <ul className="space-y-1">
              {presos.map((p) => (
                <li key={p.id}>
                  <Link to={`/presentation/${p.id}`} className="flex justify-between gap-2 hover:text-brand-600">
                    <span className="truncate">{p.topic}</span>
                    <span className="shrink-0 text-xs text-slate-500">{p.slides.length} slayd</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-500">Hali taqdimot yo'q.</p>
          )}
        </Block>

        <Block icon={Library} title="Destination" to="/destination">
          {lesson.destinationUnits.length ? (
            <div className="flex flex-wrap gap-2">
              {[...lesson.destinationUnits].sort((a, b) => a - b).map((u) => (
                <Link key={u} to={`/destination/unit/${u}`} className="btn-outline !px-3 !py-1.5">
                  Unit {u}
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-slate-500">Destination unit biriktirilmagan (Destination bo'limida biriktiriladi).</p>
          )}
        </Block>
      </div>
    </div>
  )
}
