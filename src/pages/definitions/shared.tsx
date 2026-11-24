import { useMemo, useRef, useState } from 'react'
import { Pencil, Trash2, Upload, Loader2 } from 'lucide-react'
import { useApp } from '@/context/AppProvider'
import { useUi } from '@/context/UiProvider'
import { SpeakButton } from '@/components/ui/SpeakButton'
import { deleteDefinition, importDefinitions, sortDefs, useDefinitions } from '@/services/definitions'
import { parseDefinitionsJson, type LessonGroup } from '@/services/exporters'
import type { Definition } from '@/types'

/** Definitions'ni lessonlar bo'yicha guruhlash (lesson nomi bilan) */
export function useDefinitionGroups() {
  const { items, loading } = useDefinitions()
  const { lessons } = useApp()
  const groups = useMemo<LessonGroup[]>(() => {
    const topic = new Map(lessons.map((l) => [l.number, l.topic ?? '']))
    const by = new Map<number, Definition[]>()
    for (const d of sortDefs(items)) {
      if (!by.has(d.lesson)) by.set(d.lesson, [])
      by.get(d.lesson)!.push(d)
    }
    return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([lesson, list]) => ({ lesson, topic: topic.get(lesson) ?? '', items: list }))
  }, [items, lessons])
  return { groups, items, loading }
}

export function matches(d: Definition, q: string) {
  const s = q.trim().toLowerCase()
  if (!s) return true
  return [d.word, d.wordTranslation, d.definition, d.definitionTranslation].some((x) => x.toLowerCase().includes(s))
}

function Highlight({ text, q }: { text: string; q: string }) {
  const s = q.trim()
  if (!s) return <>{text}</>
  const i = text.toLowerCase().indexOf(s.toLowerCase())
  if (i < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-amber-200 px-0.5 dark:bg-amber-500/40 dark:text-white">{text.slice(i, i + s.length)}</mark>
      {text.slice(i + s.length)}
    </>
  )
}

/** So'zlar jadvali: kompyuterda jadval, telefonda kartochkalar ro'yxati */
export function WordTable({
  items,
  q = '',
  showLesson = false,
  onEdit,
}: {
  items: Definition[]
  q?: string
  showLesson?: boolean
  onEdit: (d: Definition) => void
}) {
  const { confirm, toast } = useUi()
  async function remove(d: Definition) {
    const ok = await confirm({
      title: "So'zni o'chirish",
      message: (
        <>
          <b>{d.word}</b> so'zi o'chirilsinmi? Bu amalni qaytarib bo'lmaydi.
        </>
      ),
      confirmText: "O'chirish",
      danger: true,
    })
    if (!ok) return
    try {
      await deleteDefinition(d.id)
      toast("O'chirildi")
    } catch (e) {
      toast('Xato: ' + (e instanceof Error ? e.message : String(e)), 'error')
    }
  }

  const actions = (d: Definition) => (
    <div className="flex shrink-0 items-center">
      <SpeakButton text={d.word} />
      <button className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200" onClick={() => onEdit(d)} title="Tahrirlash">
        <Pencil size={16} />
      </button>
      <button className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10" onClick={() => remove(d)} title="O'chirish">
        <Trash2 size={16} />
      </button>
    </div>
  )

  return (
    <>
      {/* Kompyuter */}
      <div className="card hidden overflow-hidden md:block">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500 dark:bg-slate-800/50">
            <tr>
              {showLesson && <th className="px-3 py-2.5 font-medium">Lesson</th>}
              <th className="px-3 py-2.5 font-medium">So'z</th>
              <th className="px-3 py-2.5 font-medium">Tarjima</th>
              <th className="px-3 py-2.5 font-medium">Definition</th>
              <th className="px-3 py-2.5 font-medium">Definition tarjimasi</th>
              <th className="w-28" />
            </tr>
          </thead>
          <tbody>
            {items.map((d) => (
              <tr key={d.id} className="border-t border-slate-100 align-top hover:bg-slate-50/60 dark:border-slate-800 dark:hover:bg-slate-800/30">
                {showLesson && <td className="px-3 py-2.5 text-slate-500">{d.lesson}</td>}
                <td className="px-3 py-2.5 font-semibold">
                  <Highlight text={d.word} q={q} />
                </td>
                <td className="px-3 py-2.5">
                  <Highlight text={d.wordTranslation} q={q} />
                </td>
                <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                  <Highlight text={d.definition} q={q} />
                </td>
                <td className="px-3 py-2.5 text-slate-500">
                  <Highlight text={d.definitionTranslation} q={q} />
                </td>
                <td className="px-2 py-1.5">{actions(d)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Telefon */}
      <ul className="space-y-2 md:hidden">
        {items.map((d) => (
          <li key={d.id} className="card p-3 text-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold">
                  <Highlight text={d.word} q={q} />
                  {showLesson && <span className="ml-2 text-xs font-normal text-slate-400">L{d.lesson}</span>}
                </div>
                <div className="text-brand-700 dark:text-brand-300">
                  <Highlight text={d.wordTranslation} q={q} />
                </div>
              </div>
              {actions(d)}
            </div>
            {d.definition && (
              <p className="mt-1.5 text-slate-700 dark:text-slate-300">
                <Highlight text={d.definition} q={q} />
              </p>
            )}
            {d.definitionTranslation && (
              <p className="mt-0.5 text-slate-500">
                <Highlight text={d.definitionTranslation} q={q} />
              </p>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

/** JSON zaxirani import qilish tugmasi */
export function ImportButton() {
  const { confirm, toast } = useUi()
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  async function onFile(f: File) {
    try {
      const data = parseDefinitionsJson(await f.text())
      const lessonsCount = new Set(data.items.map((i) => i.lesson)).size
      const ok = await confirm({
        title: 'JSON import',
        message: (
          <>
            Faylda <b>{data.items.length}</b> ta so'z ({lessonsCount} ta lesson) bor. Ular mavjud so'zlarga qo'shiladi; shu fayldan oldin
            import qilingan so'zlar yangilanadi. Hech narsa o'chirilmaydi.
          </>
        ),
        confirmText: 'Import qilish',
      })
      if (!ok) return
      setBusy(true)
      const n = await importDefinitions(data)
      toast(`${n} ta so'z import qilindi`)
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setBusy(false)
      if (ref.current) ref.current.value = ''
    }
  }

  return (
    <>
      <input ref={ref} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      <button className="btn-outline" onClick={() => ref.current?.click()} disabled={busy}>
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />} Import (JSON)
      </button>
    </>
  )
}
