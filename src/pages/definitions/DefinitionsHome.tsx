import { useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { BookA, Download, Plus, Search } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { useApp } from '@/context/AppProvider'
import { sortDefs } from '@/services/definitions'
import type { Definition } from '@/types'
import { ExportModal } from './ExportModal'
import { EditDefinitionModal } from './EditDefinitionModal'
import { ImportButton, matches, useDefinitionGroups, WordTable } from './shared'
import { Loading } from '@/components/Loading'

export default function DefinitionsHome() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { lessons } = useApp()
  const { groups, items, loading } = useDefinitionGroups()
  const [q, setQ] = useState('')
  const [exportOpen, setExportOpen] = useState(false)
  const [editing, setEditing] = useState<Definition | null>(null)

  const results = useMemo(() => (q.trim() ? sortDefs(items.filter((d) => matches(d, q))) : []), [items, q])

  const lessonParam = params.get('lesson')
  if (lessonParam) return <Navigate to={`/definitions/lesson/${lessonParam}`} replace />

  const lessonNumbers = [...new Set([...lessons.map((l) => l.number), ...groups.map((g) => g.lesson)])].sort((a, b) => a - b)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Definitions"
        subtitle={`${items.length} ta so'z · ${groups.length} ta lessonda`}
        actions={
          <>
            <ImportButton />
            <button className="btn-outline" onClick={() => setExportOpen(true)} disabled={!items.length}>
              <Download size={16} /> Yuklab olish
            </button>
            <Link to="/definitions/add" className="btn-primary">
              <Plus size={16} /> So'z qo'shish
            </Link>
          </>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" placeholder="Hamma so'zlar ichidan qidirish…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select className="input sm:!w-52" value="" onChange={(e) => e.target.value && navigate(`/definitions/lesson/${e.target.value}`)} aria-label="Lesson bo'yicha filtr">
          <option value="">Lesson bo'yicha filtr…</option>
          {lessonNumbers.map((n) => (
            <option key={n} value={n}>
              Lesson {n}
            </option>
          ))}
        </select>
      </div>

      {q.trim() ? (
        <section className="space-y-3">
          <h2 className="text-sm text-slate-500">{results.length} ta natija</h2>
          {results.length > 0 && <WordTable items={results} q={q} showLesson onEdit={setEditing} />}
        </section>
      ) : loading ? (
        <Loading label="So‘zlar yuklanmoqda…" />
      ) : groups.length ? (
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {groups.map((g) => (
            <Link key={g.lesson} to={`/definitions/lesson/${g.lesson}`} className="card flex items-center gap-3 p-4 transition hover:border-brand-300 dark:hover:border-brand-700">
              <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-600 text-lg font-bold text-white">{g.lesson}</div>
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{g.topic || `Lesson ${g.lesson}`}</div>
                <div className="truncate text-xs text-slate-500">{g.items.slice(0, 5).map((d) => d.word).join(', ')}</div>
              </div>
              <span className="chip bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">{g.items.length}</span>
            </Link>
          ))}
        </section>
      ) : (
        <div className="card flex flex-col items-center gap-3 px-6 py-14 text-center">
          <BookA size={40} className="text-brand-400" />
          <p className="font-medium">Hali so'z qo'shilmagan</p>
          <p className="max-w-md text-sm text-slate-500">Word yoki Excel'dagi jadvalni nusxalab, bir marta Ctrl+V bilan joylang — ilova uni ustunlarga ajratadi.</p>
          <Link to="/definitions/add" className="btn-primary mt-2">
            <Plus size={16} /> So'z qo'shish
          </Link>
        </div>
      )}

      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} groups={groups} />
      <EditDefinitionModal item={editing} onClose={() => setEditing(null)} />
    </div>
  )
}
