import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft, Check, ClipboardCheck, Download, Layers, List, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { Flashcards, type FlashcardItem } from '@/components/Flashcards'
import { useApp } from '@/context/AppProvider'
import { useUi } from '@/context/UiProvider'
import { deleteDefinitions, setLessonTopic } from '@/services/definitions'
import type { Definition } from '@/types'
import { ExportModal } from './ExportModal'
import { EditDefinitionModal } from './EditDefinitionModal'
import { matches, useDefinitionGroups, WordTable } from './shared'
import { Loading } from '@/components/Loading'

export default function DefinitionsLesson() {
  const n = Number(useParams().n)
  const { lessons } = useApp()
  const { groups, loading } = useDefinitionGroups()
  const { confirm, toast } = useUi()
  const lessonDoc = lessons.find((l) => l.number === n)
  const group = groups.find((g) => g.lesson === n)
  const items = useMemo(() => group?.items ?? [], [group])

  const [q, setQ] = useState('')
  const [mode, setMode] = useState<'table' | 'cards'>('table')
  const [editing, setEditing] = useState<Definition | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [topicEdit, setTopicEdit] = useState<string | null>(null)

  const filtered = useMemo(() => items.filter((d) => matches(d, q)), [items, q])
  const cards = useMemo<FlashcardItem[]>(
    () =>
      filtered.map((d) => ({
        id: d.id,
        speak: d.word,
        front: <div className="text-3xl font-bold">{d.word}</div>,
        back: (
          <div className="space-y-3 text-center">
            <div className="text-xl font-semibold text-brand-700 dark:text-brand-300">{d.wordTranslation || '—'}</div>
            {d.definition && <p className="text-base">{d.definition}</p>}
            {d.definitionTranslation && <p className="text-sm text-slate-500">{d.definitionTranslation}</p>}
          </div>
        ),
      })),
    [filtered],
  )

  async function saveTopic() {
    if (topicEdit === null) return
    try {
      await setLessonTopic(n, topicEdit.trim())
      setTopicEdit(null)
      toast('Lesson nomi saqlandi')
    } catch (e) {
      toast('Xato: ' + (e instanceof Error ? e.message : String(e)), 'error')
    }
  }

  async function deleteAll() {
    const ok = await confirm({
      title: `Lesson ${n} so'zlarini o'chirish`,
      message: (
        <>
          Lesson {n} dagi <b>hamma {items.length} ta so'z</b> o'chirilsinmi? Bu amalni qaytarib bo'lmaydi. Avval «Yuklab olish → JSON» bilan zaxira
          olishni tavsiya qilaman.
        </>
      ),
      confirmText: "Hammasini o'chirish",
      danger: true,
    })
    if (!ok) return
    await deleteDefinitions(items.map((d) => d.id))
    toast(`${items.length} ta so'z o'chirildi`)
  }

  const topic = lessonDoc?.topic ?? group?.topic ?? ''

  return (
    <div className="space-y-6">
      <Link to="/definitions" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
        <ArrowLeft size={16} /> Definitions
      </Link>

      <PageHeader
        title={
          topicEdit !== null ? (
            <span className="flex items-center gap-2">
              <span>Lesson {n} ·</span>
              <input className="input !w-auto !text-lg" value={topicEdit} onChange={(e) => setTopicEdit(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && saveTopic()} autoFocus placeholder="Lesson nomi" />
              <button className="btn-ghost !p-2" onClick={saveTopic} title="Saqlash">
                <Check size={18} />
              </button>
              <button className="btn-ghost !p-2" onClick={() => setTopicEdit(null)} title="Bekor qilish">
                <X size={18} />
              </button>
            </span>
          ) : (
            <span className="flex items-center gap-2">
              Lesson {n}
              {topic && <span className="font-normal text-slate-500">· {topic}</span>}
              <button className="btn-ghost !p-1.5 text-slate-400" onClick={() => setTopicEdit(topic)} title="Lesson nomini o'zgartirish">
                <Pencil size={16} />
              </button>
            </span>
          )
        }
        subtitle={`${items.length} ta so'z`}
        actions={
          <>
            <Link to={`/tests?lesson=${n}`} className="btn-outline">
              <ClipboardCheck size={16} /> Test
            </Link>
            <button className="btn-outline" onClick={() => setExportOpen(true)} disabled={!items.length}>
              <Download size={16} /> Yuklab olish
            </button>
            <Link to={`/definitions/add?lesson=${n}`} className="btn-primary">
              <Plus size={16} /> So'z qo'shish
            </Link>
          </>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Shu lessondan qidirish…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="flex rounded-xl border border-slate-300 p-0.5 dark:border-slate-700">
          <button className={`btn !py-1.5 ${mode === 'table' ? 'bg-brand-600 text-white' : ''}`} onClick={() => setMode('table')}>
            <List size={16} /> Jadval
          </button>
          <button className={`btn !py-1.5 ${mode === 'cards' ? 'bg-brand-600 text-white' : ''}`} onClick={() => setMode('cards')}>
            <Layers size={16} /> Kartochka
          </button>
        </div>
      </div>

      {loading ? (
        <Loading label="So‘zlar yuklanmoqda…" />
      ) : !items.length ? (
        <div className="card px-6 py-14 text-center text-sm text-slate-500">
          Bu lessonda hali so'z yo'q.{' '}
          <Link className="text-brand-600 hover:underline" to={`/definitions/add?lesson=${n}`}>
            So'z qo'shish
          </Link>
        </div>
      ) : mode === 'cards' ? (
        <Flashcards items={cards} />
      ) : (
        <>
          <WordTable items={filtered} q={q} onEdit={setEditing} />
          <div className="flex justify-end">
            <button className="btn-ghost text-rose-600" onClick={deleteAll}>
              <Trash2 size={16} /> Lessondagi hamma so'zni o'chirish
            </button>
          </div>
        </>
      )}

      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} groups={groups} preselect={[n]} />
      <EditDefinitionModal item={editing} onClose={() => setEditing(null)} />
    </div>
  )
}
