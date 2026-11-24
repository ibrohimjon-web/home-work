import { useState } from 'react'
import { Loader2, Plus, Save, Trash2, X } from 'lucide-react'
import { FilePanel } from '@/components/FilePanel'
import { saveUnit, type MurphyExercise, type MurphyUnit } from '@/services/murphy'
import type { ExerciseKind } from '@/types/exercise'

const KINDS: ExerciseKind[] = ['gap', 'choice', 'match', 'correct', 'short', 'truefalse']

/** Unitni ko'rib chiqish: chapda tahrir, o'ngda asl PDF sahifa */
export function UnitEditor({ unit, onCancel, onSaved }: { unit: MurphyUnit; onCancel: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(unit.title)
  const [sections, setSections] = useState(unit.sections.map((s) => ({ ...s })))
  const [exercises, setExercises] = useState<MurphyExercise[]>(JSON.parse(JSON.stringify(unit.exercises)))
  const [reviewed, setReviewed] = useState(true)
  const [page, setPage] = useState(unit.pdfPages[0])
  const [busy, setBusy] = useState(false)

  const updEx = (i: number, p: Partial<MurphyExercise>) => setExercises((es) => es.map((e, k) => (k === i ? { ...e, ...p } : e)))
  const updItem = (i: number, j: number, p: Partial<MurphyExercise['items'][number]>) =>
    setExercises((es) => es.map((e, k) => (k === i ? { ...e, items: e.items.map((it, q) => (q === j ? { ...it, ...p } : it)) } : e)))

  async function save() {
    setBusy(true)
    try {
      await saveUnit(unit.unit, { title: title.trim(), sections, exercises, reviewed })
      onSaved()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:gap-6">
      <div className="min-w-0 space-y-5 pb-24">
        <div className="flex items-center gap-2">
          <h1 className="mr-auto text-xl font-bold">Unit {unit.unit} — ko'rib chiqish</h1>
          <button className="btn-ghost" onClick={onCancel}>
            <X size={16} /> Bekor
          </button>
        </div>

        <label className="block space-y-1 text-sm">
          <span className="font-medium">Sarlavha</span>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Tushuntirish bo'limlari</h2>
            <button className="btn-ghost !py-1 text-xs" onClick={() => setPage(unit.pdfPages[0])}>
              Chap sahifani ko'rsatish
            </button>
          </div>
          {sections.map((s, i) => (
            <div key={i} className="card space-y-2 p-3">
              <div className="flex gap-2">
                <input className="input !w-14 text-center font-bold" value={s.id} onChange={(e) => setSections((ss) => ss.map((x, k) => (k === i ? { ...x, id: e.target.value } : x)))} />
                <input
                  className="input"
                  placeholder="Bo'lim sarlavhasi (ixtiyoriy)"
                  value={s.title ?? ''}
                  onChange={(e) => setSections((ss) => ss.map((x, k) => (k === i ? { ...x, title: e.target.value || undefined } : x)))}
                />
                <button className="btn-ghost !p-2 text-rose-600" onClick={() => setSections((ss) => ss.filter((_, k) => k !== i))} title="O'chirish">
                  <Trash2 size={15} />
                </button>
              </div>
              <textarea
                className="input font-mono text-xs"
                rows={Math.min(18, Math.max(5, s.content.split('\n').length + 1))}
                value={s.content}
                onChange={(e) => setSections((ss) => ss.map((x, k) => (k === i ? { ...x, content: e.target.value } : x)))}
              />
            </div>
          ))}
          <button className="btn-outline !py-1 text-xs" onClick={() => setSections((ss) => [...ss, { id: String.fromCharCode(65 + ss.length), content: '' }])}>
            <Plus size={14} /> Bo'lim
          </button>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Mashqlar</h2>
            <button className="btn-ghost !py-1 text-xs" onClick={() => setPage(unit.pdfPages[1])}>
              O'ng sahifani ko'rsatish
            </button>
          </div>
          {exercises.map((e, i) => (
            <div key={i} className="card space-y-2 p-3 text-sm">
              <div className="flex flex-wrap gap-2">
                <input className="input !w-20 font-bold" value={e.number} onChange={(ev) => updEx(i, { number: ev.target.value })} />
                <select className="input !w-auto" value={e.kind} onChange={(ev) => updEx(i, { kind: ev.target.value as ExerciseKind })}>
                  {KINDS.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <label className="flex items-center gap-1.5 text-xs">
                  <input type="checkbox" className="accent-brand-600" checked={e.answersFromKey} onChange={(ev) => updEx(i, { answersFromKey: ev.target.checked })} />
                  Javoblar kitob kalitidan
                </label>
                <button className="btn-ghost ml-auto !p-2 text-rose-600" onClick={() => setExercises((es) => es.filter((_, k) => k !== i))} title="Mashqni o'chirish">
                  <Trash2 size={15} />
                </button>
              </div>
              <textarea className="input" rows={2} value={e.instruction} onChange={(ev) => updEx(i, { instruction: ev.target.value })} placeholder="Ko'rsatma" />
              <input className="input" value={e.example ?? ''} onChange={(ev) => updEx(i, { example: ev.target.value || undefined })} placeholder="Misol (ixtiyoriy)" />
              <input
                className="input"
                value={(e.wordBank ?? []).join(', ')}
                onChange={(ev) => updEx(i, { wordBank: ev.target.value ? ev.target.value.split(',').map((x) => x.trim()).filter(Boolean) : undefined })}
                placeholder="So'zlar ro'yxati (vergul bilan, ixtiyoriy)"
              />
              <ol className="space-y-2">
                {e.items.map((it, j) => (
                  <li key={j} className="grid gap-1.5 rounded-lg bg-slate-50 p-2 sm:grid-cols-[1fr_1fr_auto] dark:bg-slate-800/40">
                    <textarea className="input text-xs" rows={2} value={it.prompt} onChange={(ev) => updItem(i, j, { prompt: ev.target.value })} placeholder="Savol (bo'sh joy: _____)" />
                    <div className="space-y-1">
                      <input className="input text-xs" value={it.answer} onChange={(ev) => updItem(i, j, { answer: ev.target.value })} placeholder="Javob (bir nechta bo'sh joy: a|b)" />
                      <input
                        className="input text-xs"
                        value={(it.alternatives ?? []).join(' ; ')}
                        onChange={(ev) => updItem(i, j, { alternatives: ev.target.value ? ev.target.value.split(';').map((x) => x.trim()).filter(Boolean) : undefined })}
                        placeholder="Boshqa to'g'ri javoblar (; bilan)"
                      />
                      {(e.kind === 'choice' || it.options) && (
                        <input
                          className="input text-xs"
                          value={(it.options ?? []).join(' / ')}
                          onChange={(ev) => updItem(i, j, { options: ev.target.value.split('/').map((x) => x.trim()).filter(Boolean) })}
                          placeholder="Variantlar (/ bilan)"
                        />
                      )}
                    </div>
                    <button className="btn-ghost !p-1.5 text-rose-600" onClick={() => updEx(i, { items: e.items.filter((_, q) => q !== j) })} title="O'chirish">
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ol>
              <button className="btn-outline !py-1 text-xs" onClick={() => updEx(i, { items: [...e.items, { prompt: '', answer: '' }] })}>
                <Plus size={14} /> Savol
              </button>
            </div>
          ))}
        </section>

        <div className="fixed inset-x-0 bottom-16 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:bottom-0 md:left-60 dark:border-slate-800 dark:bg-slate-900/95">
          <div className="mx-auto flex max-w-6xl items-center gap-3">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="accent-emerald-600" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
              Tekshirildi
            </label>
            <button className="btn-ghost ml-auto" onClick={onCancel}>
              Bekor qilish
            </button>
            <button className="btn-primary" onClick={save} disabled={busy}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Saqlash
            </button>
          </div>
        </div>
      </div>
      <aside className="sticky top-4 hidden h-[calc(100dvh-2rem)] lg:block">
        <FilePanel key={page} category="murphy" page={page} onClose={onCancel} />
      </aside>
    </div>
  )
}
