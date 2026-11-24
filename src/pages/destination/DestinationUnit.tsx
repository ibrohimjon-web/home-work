import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Circle,
  ClipboardList,
  FileText,
  Layers,
  Link2,
  List,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { Flashcards, type FlashcardItem } from '@/components/Flashcards'
import { FilePanel } from '@/components/FilePanel'
import { ExerciseView } from '@/components/exercises/ExerciseView'
import { Modal } from '@/components/ui/Modal'
import { SpeakButton } from '@/components/ui/SpeakButton'
import { useApp } from '@/context/AppProvider'
import { useUi } from '@/context/UiProvider'
import { splitByWord } from '@/lib/highlight'
import {
  getUnitExercises,
  GROUP_UZ,
  saveUnitExercises,
  SECTION_ORDER,
  SECTION_UZ,
  setLearned,
  setUnitLessons,
  sortWords,
  unitTitle,
  useDestinationUnits,
  useDestinationWords,
} from '@/services/destination'
import { destinationExercisePrompt, generateExercises, normalizeExercises } from '@/services/exerciseGen'
import type { DestinationSectionTitle, DestinationWord } from '@/types'
import type { ExerciseSet } from '@/types/exercise'
import { WordModal } from './WordModal'

type View = 'words' | 'text' | 'cards' | 'exercises'

/** Gapdagi so'zni qalin qilib ko'rsatish */
export function Example({ word, text }: { word: string; text: string }) {
  const parts = splitByWord(word, text)
  if (!parts) return <>{text}</>
  return (
    <>
      {parts[0]}
      <b className="font-semibold text-brand-700 dark:text-brand-300">{parts[1]}</b>
      {parts[2]}
    </>
  )
}

/** So'zlarni sarlavha va (Word patterns'da) guruh bo'yicha bo'lish */
function groupWords(words: DestinationWord[]) {
  const out: Array<{ section: DestinationSectionTitle; groups: Array<{ group: string | null; words: DestinationWord[] }> }> = []
  for (const s of SECTION_ORDER) {
    const ws = words.filter((w) => w.section === s)
    if (!ws.length) continue
    const groups: Array<{ group: string | null; words: DestinationWord[] }> = []
    for (const w of ws) {
      const last = groups[groups.length - 1]
      if (last && last.group === w.group) last.words.push(w)
      else groups.push({ group: w.group, words: [w] })
    }
    out.push({ section: s, groups })
  }
  return out
}

export default function DestinationUnit() {
  const unitNo = Number(useParams().u)
  const [params] = useSearchParams()
  const focusId = params.get('word')
  const { items: units } = useDestinationUnits()
  const { items: allWords, loading } = useDestinationWords()
  const unit = units.find((u) => u.unit === unitNo)

  const [view, setView] = useState<View>('words')
  const [section, setSection] = useState<DestinationSectionTitle | 'all'>('all')
  const [q, setQ] = useState('')
  const [onlyNew, setOnlyNew] = useState(false)
  const [pdfOpen, setPdfOpen] = useState(false)
  const [editing, setEditing] = useState<DestinationWord | null>(null)
  const [adding, setAdding] = useState(false)
  const [linkOpen, setLinkOpen] = useState(false)

  const unitWords = useMemo(() => sortWords(allWords.filter((w) => w.unit === unitNo)), [allWords, unitNo])
  const words = useMemo(() => {
    const s = q.trim().toLowerCase()
    return unitWords.filter(
      (w) =>
        (section === 'all' || w.section === section) &&
        (!onlyNew || !w.learned) &&
        (!s || w.word.toLowerCase().includes(s) || w.translation.toLowerCase().includes(s) || w.example.toLowerCase().includes(s)),
    )
  }, [unitWords, section, onlyNew, q])

  useEffect(() => {
    if (!focusId || loading) return
    const el = document.getElementById(`w-${focusId}`)
    el?.scrollIntoView({ block: 'center' })
    el?.classList.add('ring-2', 'ring-amber-400')
  }, [focusId, loading, view])

  const learned = unitWords.filter((w) => w.learned).length
  const nextOrder = (s: DestinationSectionTitle) => Math.max(-1, ...unitWords.filter((w) => w.section === s).map((w) => w.order)) + 1

  const views: Array<[View, string, typeof List]> = [
    ['words', "So'zlar", List],
    ['text', 'Matn', BookOpen],
    ['cards', 'Kartochka', Layers],
    ['exercises', 'Mashqlar', ClipboardList],
  ]

  return (
    <div className={pdfOpen ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:gap-6' : ''}>
      <div className="min-w-0 space-y-5">
        <Link to="/destination" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
          <ArrowLeft size={16} /> Destination
        </Link>

        <PageHeader
          title={`Unit ${unitNo}${unit ? `. ${unitTitle(unit.title)}` : ''}`}
          subtitle={`${unitWords.length} ta so'z · ${learned} tasi o'rganilgan`}
          actions={
            <>
              <button className="btn-outline" onClick={() => setLinkOpen(true)}>
                <Link2 size={16} />
                {unit?.lessons.length ? `Lesson ${unit.lessons.join(', ')}` : 'Lessonga biriktirish'}
              </button>
              <button className={pdfOpen ? 'btn-primary' : 'btn-outline'} onClick={() => setPdfOpen((v) => !v)}>
                <FileText size={16} /> PDF
              </button>
              <button className="btn-primary" onClick={() => setAdding(true)}>
                <Plus size={16} /> So'z
              </button>
            </>
          }
        />

        {/* Ko'rinish */}
        <div className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 p-1 dark:border-slate-800">
          {views.map(([v, label, Icon]) => (
            <button key={v} className={`btn flex-1 !py-1.5 whitespace-nowrap ${view === v ? 'bg-brand-600 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`} onClick={() => setView(v)}>
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>

        {view !== 'exercises' && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative flex-1">
              <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
              <input className="input pl-9" placeholder="Qidirish…" value={q} onChange={(e) => setQ(e.target.value)} />
            </label>
            <select className="input sm:!w-56" value={section} onChange={(e) => setSection(e.target.value as DestinationSectionTitle | 'all')} aria-label="Sarlavha bo'yicha filtr">
              <option value="all">Hamma sarlavhalar</option>
              {SECTION_ORDER.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm whitespace-nowrap">
              <input type="checkbox" className="accent-brand-600" checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)} />
              Faqat o'rganilmaganlar
            </label>
          </div>
        )}

        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">Yuklanmoqda…</p>
        ) : view === 'words' ? (
          <WordsView words={words} onEdit={setEditing} />
        ) : view === 'text' ? (
          <TextView words={words} onEdit={setEditing} />
        ) : view === 'cards' ? (
          <CardsView words={words} />
        ) : (
          <ExercisesView unitNo={unitNo} title={unit ? unitTitle(unit.title) : ''} words={unitWords} />
        )}
      </div>

      {pdfOpen && (
        <>
          <aside className="sticky top-4 hidden h-[calc(100dvh-2rem)] lg:block">
            <FilePanel category="destination" onClose={() => setPdfOpen(false)} />
          </aside>
          <div className="fixed inset-0 z-40 bg-white p-2 lg:hidden dark:bg-slate-900">
            <FilePanel category="destination" onClose={() => setPdfOpen(false)} />
          </div>
        </>
      )}

      <WordModal
        open={!!editing || adding}
        word={editing}
        unit={unitNo}
        defaultSection={section === 'all' ? 'Topic vocabulary' : section}
        nextOrder={nextOrder}
        onClose={() => {
          setEditing(null)
          setAdding(false)
        }}
      />
      {unit && <LinkLessonsModal open={linkOpen} onClose={() => setLinkOpen(false)} unit={unitNo} current={unit.lessons} />}
    </div>
  )
}

function LearnedToggle({ w }: { w: DestinationWord }) {
  return (
    <button
      onClick={(e) => {
        e.stopPropagation()
        void setLearned(w.id, !w.learned)
      }}
      className={`shrink-0 rounded-full p-0.5 transition ${w.learned ? 'text-emerald-500' : 'text-slate-300 hover:text-emerald-400 dark:text-slate-600'}`}
      title={w.learned ? "O'rganildi (bekor qilish)" : "O'rgandim deb belgilash"}
      aria-pressed={w.learned}
    >
      {w.learned ? <CheckCircle2 size={20} /> : <Circle size={20} />}
    </button>
  )
}

function EditBtn({ onClick }: { onClick: () => void }) {
  return (
    <button className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200" onClick={onClick} title="Tahrirlash">
      <Pencil size={15} />
    </button>
  )
}

function WordsView({ words, onEdit }: { words: DestinationWord[]; onEdit: (w: DestinationWord) => void }) {
  if (!words.length) return <p className="py-10 text-center text-sm text-slate-500">So'z topilmadi.</p>
  return (
    <div className="space-y-6">
      {groupWords(words).map(({ section, groups }) => (
        <section key={section} className="space-y-2">
          <h2 className="flex items-baseline gap-2 font-semibold">
            {section} <span className="text-xs font-normal text-slate-500">{SECTION_UZ[section]}</span>
          </h2>
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <tbody>
                {groups.map((g, gi) => (
                  <Fragment key={gi}>
                    {g.group && (
                      <tr className="bg-slate-50 dark:bg-slate-800/50">
                        <td colSpan={4} className="px-3 py-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                          {GROUP_UZ[g.group] ?? g.group}
                        </td>
                      </tr>
                    )}
                    {g.words.map((w) => (
                      <tr id={`w-${w.id}`} key={w.id} className={`border-t border-slate-100 first:border-0 dark:border-slate-800 ${w.learned ? 'opacity-60' : ''}`}>
                        <td className="w-8 py-2 pl-3">
                          <LearnedToggle w={w} />
                        </td>
                        <td className="py-2 pr-3 font-semibold">{w.word}</td>
                        <td className="py-2 pr-2 text-slate-600 dark:text-slate-400">{w.translation}</td>
                        <td className="w-20 py-1 pr-2 text-right whitespace-nowrap">
                          <SpeakButton text={w.word} />
                          <EditBtn onClick={() => onEdit(w)} />
                        </td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  )
}

function TextView({ words, onEdit }: { words: DestinationWord[]; onEdit: (w: DestinationWord) => void }) {
  if (!words.length) return <p className="py-10 text-center text-sm text-slate-500">So'z topilmadi.</p>
  return (
    <article className="card space-y-8 px-5 py-6 font-serif sm:px-8">
      {groupWords(words).map(({ section, groups }) => (
        <section key={section} className="space-y-4">
          <h2 className="border-b-2 border-amber-400 pb-1 font-sans text-lg font-bold text-amber-700 dark:text-amber-400">{section}</h2>
          {groups.map((g, gi) => (
            <div key={gi} className="space-y-4">
              {g.group && <h3 className="font-sans text-sm font-semibold tracking-wide text-slate-500 uppercase">{g.group}</h3>}
              {g.words.map((w) => (
                <div id={`w-${w.id}`} key={w.id} className={`group rounded-lg ${w.learned ? 'opacity-60' : ''}`}>
                  <div className="flex items-center gap-2 font-sans">
                    <LearnedToggle w={w} />
                    <span className="text-base font-bold">{w.word}</span>
                    <span className="text-sm text-slate-500">— {w.translation}</span>
                    <span className="ml-auto flex opacity-60 group-hover:opacity-100">
                      <SpeakButton text={w.word} />
                      <EditBtn onClick={() => onEdit(w)} />
                    </span>
                  </div>
                  {w.example && (
                    <div className="mt-1 ml-8 border-l-2 border-slate-200 pl-3 dark:border-slate-700">
                      <p className="text-[15px] leading-relaxed">
                        <Example word={w.word} text={w.example} />
                        <SpeakButton text={w.example} size={14} className="ml-1 inline-block align-middle" />
                      </p>
                      {w.exampleTranslation && <p className="text-sm text-slate-500 italic">{w.exampleTranslation}</p>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
        </section>
      ))}
    </article>
  )
}

function CardsView({ words }: { words: DestinationWord[] }) {
  const items = useMemo<FlashcardItem[]>(
    () =>
      words.map((w) => ({
        id: w.id,
        speak: w.word,
        front: (
          <div className="space-y-2 text-center">
            <div className="text-xs tracking-wide text-slate-400 uppercase">{w.section}</div>
            <div className="text-3xl font-bold">{w.word}</div>
          </div>
        ),
        back: (
          <div className="space-y-3 text-center">
            <div className="text-xl font-semibold text-brand-700 dark:text-brand-300">{w.translation}</div>
            {w.example && (
              <p className="font-serif">
                <Example word={w.word} text={w.example} />
              </p>
            )}
            {w.exampleTranslation && <p className="text-sm text-slate-500 italic">{w.exampleTranslation}</p>}
          </div>
        ),
      })),
    [words],
  )
  return <Flashcards items={items} />
}

function ExercisesView({ unitNo, title, words }: { unitNo: number; title: string; words: DestinationWord[] }) {
  const { toast, confirm } = useUi()
  const [set, setSet] = useState<ExerciseSet | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    setLoading(true)
    getUnitExercises(unitNo)
      .then((s) => alive && setSet(s ? { ...s, exercises: normalizeExercises(s) } : null))
      .catch((e) => toast(String(e), 'error'))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [unitNo, toast])

  async function create() {
    if (set) {
      const ok = await confirm({ title: 'Qayta yaratish', message: 'Saqlangan mashqlar yangilari bilan almashtiriladi. Davom etilsinmi?', confirmText: 'Qayta yaratish' })
      if (!ok) return
    }
    setBusy(true)
    try {
      const s = await generateExercises({ prompt: destinationExercisePrompt(title, words) })
      await saveUnitExercises(unitNo, s)
      setSet(s)
      toast('Mashqlar tayyor')
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <p className="py-10 text-center text-sm text-slate-500">Yuklanmoqda…</p>
  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <Sparkles size={20} className="text-amber-500" />
        <p className="min-w-0 flex-1 text-sm text-slate-600 dark:text-slate-400">
          {set
            ? `AI shu unit so'zlaridan ${set.exercises.length} ta mashq tuzgan (${new Date(set.createdAt).toLocaleDateString('uz')}).`
            : "Kitobda mashq yo'q — AI shu unit so'zlaridan mashqlar tuzib beradi. Natija saqlanadi."}
        </p>
        <button className={set ? 'btn-outline' : 'btn-primary'} onClick={create} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : set ? <RefreshCw size={16} /> : <Sparkles size={16} />}
          {busy ? 'Tuzilmoqda…' : set ? 'Qayta yaratish' : 'Mashq yaratish'}
        </button>
      </div>
      {set?.exercises.map((ex, i) => <ExerciseView key={`${set.createdAt}-${i}`} exercise={ex} index={i} />)}
    </div>
  )
}

function LinkLessonsModal({ open, onClose, unit, current }: { open: boolean; onClose: () => void; unit: number; current: number[] }) {
  const { lessons } = useApp()
  const { toast } = useUi()
  const [sel, setSel] = useState<number[]>(current)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) setSel(current)
  }, [open, current])

  async function save() {
    setBusy(true)
    try {
      await setUnitLessons(unit, sel, current)
      toast('Saqlandi')
      onClose()
    } catch (e) {
      toast('Xato: ' + (e instanceof Error ? e.message : String(e)), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Unit ${unit} — qaysi lessonlarga tegishli?`}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            Bekor qilish
          </button>
          <button className="btn-primary" onClick={save} disabled={busy}>
            {busy && <Loader2 size={16} className="animate-spin" />} Saqlash
          </button>
        </>
      }
    >
      <p className="mb-3 text-sm text-slate-500">Destination unit raqamlari lesson raqamlariga to'g'ri kelmaydi — kerakli lessonlarni belgilang.</p>
      <div className="grid grid-cols-5 gap-2">
        {lessons.map((l) => {
          const on = sel.includes(l.number)
          return (
            <button
              key={l.id}
              className={`rounded-xl border py-2 text-sm font-medium transition ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 hover:border-brand-300 dark:border-slate-700'}`}
              onClick={() => setSel(on ? sel.filter((x) => x !== l.number) : [...sel, l.number])}
            >
              {l.number}
            </button>
          )
        })}
      </div>
    </Modal>
  )
}
