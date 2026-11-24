import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ArrowLeft, ClipboardPaste, Loader2, Plus, Save, Sparkles, Trash2 } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { Modal } from '@/components/ui/Modal'
import { useApp } from '@/context/AppProvider'
import { useUi } from '@/context/UiProvider'
import { parseClipboard, ROLE_LABELS, type ColumnRole, type ParsedTable } from '@/lib/paste'
import { normWord, saveDefinitions, setLessonTopic, useDefinitions, type DupAction } from '@/services/definitions'
import { fillTranslations } from '@/services/translate'
import type { DefinitionInput } from '@/types'

type Field = keyof DefinitionInput
const FIELDS: Field[] = ['word', 'wordTranslation', 'definition', 'definitionTranslation']

interface Row extends DefinitionInput {
  key: number
  src: number // qaysi joylashdan kelgan (0 — qo'lda)
  ai: Field[] // AI to'ldirgan kataklar (tekshirish uchun ajratiladi)
}

let keySeq = 1
const empty = (): DefinitionInput => ({ word: '', wordTranslation: '', definition: '', definitionTranslation: '' })

function rowsFromParsed(p: ParsedTable, src: number): Row[] {
  return p.rows
    .map((cells) => {
      const r: Row = { ...empty(), key: keySeq++, src, ai: [] }
      p.roles.forEach((role, c) => {
        if (role !== 'skip' && cells[c]) r[role] = r[role] ? `${r[role]} ${cells[c]}` : cells[c]
      })
      return r
    })
    .filter((r) => FIELDS.some((f) => r[f]))
}

interface Dup {
  index: number
  existingId?: string
  existingText?: string
  inBatch: boolean
  action: DupAction
}

export default function DefinitionsAdd() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { lessons } = useApp()
  const { items: allDefs } = useDefinitions()
  const { toast } = useUi()

  const [lesson, setLesson] = useState<number>(Number(params.get('lesson')) || 1)
  const lessonDoc = lessons.find((l) => l.number === lesson)
  const [topic, setTopic] = useState('')
  const topicTouched = useRef(false)
  useEffect(() => {
    if (!topicTouched.current) setTopic(lessonDoc?.topic ?? '')
  }, [lessonDoc?.topic, lesson])

  const [rows, setRows] = useState<Row[]>([])
  const [lastPaste, setLastPaste] = useState<{ id: number; parsed: ParsedTable } | null>(null)
  const [manual, setManual] = useState<DefinitionInput>(empty())
  const [aiBusy, setAiBusy] = useState<[number, number] | null>(null)
  const [saving, setSaving] = useState(false)
  const [dups, setDups] = useState<Dup[] | null>(null)

  // --- Joylash ---
  function onPaste(e: React.ClipboardEvent) {
    e.preventDefault()
    const html = e.clipboardData.getData('text/html')
    const text = e.clipboardData.getData('text/plain')
    const parsed = parseClipboard(html, text)
    if (!parsed.rows.length) return toast("Joylangan matndan qator topilmadi", 'error')
    const id = Date.now()
    setLastPaste({ id, parsed })
    setRows((r) => [...r, ...rowsFromParsed(parsed, id)])
    toast(
      `${parsed.rows.length} ta qator ajratildi${parsed.headerSkipped ? ' (sarlavha qatori o‘tkazib yuborildi)' : ''}`,
      'info',
    )
  }

  function remap(col: number, role: ColumnRole) {
    if (!lastPaste) return
    const roles = [...lastPaste.parsed.roles]
    // bir rol faqat bitta ustunda bo'ladi
    if (role !== 'skip') roles.forEach((r, i) => r === role && (roles[i] = 'skip'))
    roles[col] = role
    const parsed = { ...lastPaste.parsed, roles }
    setLastPaste({ ...lastPaste, parsed })
    setRows((r) => {
      const idx = r.findIndex((x) => x.src === lastPaste.id)
      const others = r.filter((x) => x.src !== lastPaste.id)
      const fresh = rowsFromParsed(parsed, lastPaste.id)
      const at = idx < 0 ? others.length : idx
      return [...others.slice(0, at), ...fresh, ...others.slice(at)]
    })
  }

  // --- Tahrirlash ---
  const setCell = (key: number, f: Field, v: string) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, [f]: v, ai: r.ai.filter((x) => x !== f) } : r)))
  const removeRow = (key: number) => setRows((rs) => rs.filter((r) => r.key !== key))

  function addManual(e: React.FormEvent) {
    e.preventDefault()
    if (!manual.word.trim()) return
    setRows((r) => [...r, { ...manual, key: keySeq++, src: 0, ai: [] }])
    setManual(empty())
    ;(document.getElementById('manual-word') as HTMLInputElement | null)?.focus()
  }

  const missing = rows.filter((r) => r.word && (!r.wordTranslation || !r.definitionTranslation || !r.definition)).length

  async function runAi() {
    setAiBusy([0, missing])
    try {
      const { rows: filledRows, filled } = await fillTranslations(rows, (d, t) => setAiBusy([d, t]))
      setRows(
        filledRows.map((r, i) => ({
          ...(r as Row),
          ai: [...rows[i].ai, ...FIELDS.filter((f) => filled.has(`${i}:${f}`))],
        })),
      )
      toast(`AI ${filled.size} ta katakni to'ldirdi — sariq kataklarni tekshiring`, 'info')
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setAiBusy(null)
    }
  }

  // --- Saqlash ---
  const lessonDefs = useMemo(() => allDefs.filter((d) => d.lesson === lesson), [allDefs, lesson])

  function startSave() {
    const valid = rows.filter((r) => r.word.trim())
    if (!valid.length) return toast("Saqlash uchun kamida bitta so'z kerak", 'error')
    const existing = new Map(lessonDefs.map((d) => [normWord(d.word), d]))
    const seen = new Set<string>()
    const found: Dup[] = []
    valid.forEach((r, index) => {
      const k = normWord(r.word)
      const ex = existing.get(k)
      if (ex) found.push({ index, existingId: ex.id, existingText: ex.definition || ex.wordTranslation, inBatch: false, action: 'skip' })
      else if (seen.has(k)) found.push({ index, inBatch: true, action: 'skip' })
      seen.add(k)
    })
    if (found.length) setDups(found)
    else void doSave(valid, [])
  }

  async function doSave(valid: Row[], dupList: Dup[]) {
    setSaving(true)
    try {
      if (topic.trim() !== (lessonDoc?.topic ?? '') || !lessonDoc) await setLessonTopic(lesson, topic.trim())
      const actions = new Map(dupList.map((d) => [d.index, { action: d.action, existingId: d.existingId }]))
      const res = await saveDefinitions(lesson, valid, actions)
      toast(
        `Saqlandi: ${res.added} ta yangi` + (res.updated ? `, ${res.updated} ta yangilandi` : '') + (res.skipped ? `, ${res.skipped} ta o'tkazildi` : ''),
      )
      navigate(`/definitions/lesson/${lesson}`)
    } catch (e) {
      toast('Saqlashda xato: ' + (e instanceof Error ? e.message : String(e)), 'error')
    } finally {
      setSaving(false)
      setDups(null)
    }
  }

  const validRows = rows.filter((r) => r.word.trim())

  return (
    <div className="space-y-6">
      <Link to="/definitions" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
        <ArrowLeft size={16} /> Definitions
      </Link>
      <PageHeader title="So'zlarni qo'shish" subtitle="Avval lessonni tanlang, keyin jadvalni joylang yoki so'zlarni qo'lda kiriting." />

      {/* 1. Lesson */}
      <section className="card grid gap-4 p-5 sm:grid-cols-[160px_1fr]">
        <label className="space-y-1.5">
          <span className="text-sm font-medium">Lesson raqami</span>
          <input
            type="number"
            min={1}
            max={99}
            className="input"
            value={lesson}
            onChange={(e) => {
              topicTouched.current = false
              setLesson(Math.max(1, Number(e.target.value) || 1))
            }}
          />
        </label>
        <label className="space-y-1.5">
          <span className="text-sm font-medium">Lesson nomi</span>
          <input
            className="input"
            placeholder="masalan: Travel and holidays"
            value={topic}
            onChange={(e) => {
              topicTouched.current = true
              setTopic(e.target.value)
            }}
          />
          <span className="block text-xs text-slate-500">
            {lessonDefs.length ? `Bu lessonda hozir ${lessonDefs.length} ta so'z bor — yangilari ularga qo'shiladi.` : "Bu lessonda hali so'z yo'q."}
          </span>
        </label>
      </section>

      {/* 2. Joylash */}
      <section className="space-y-3">
        <h2 className="font-semibold">Jadvalni joylash</h2>
        <textarea
          className="input min-h-28 cursor-text border-2 border-dashed text-center leading-[6rem] placeholder:text-slate-400"
          placeholder="Word / Excel / Google Sheets'dan jadvalni nusxalab, shu yerni bosing va Ctrl+V qiling"
          onPaste={onPaste}
          value=""
          onChange={() => {}}
          aria-label="Jadvalni joylash maydoni"
        />
        <p className="flex items-center gap-1.5 text-xs text-slate-500">
          <ClipboardPaste size={14} /> Ustunlar tartibi: So'z · So'z tarjimasi · Definition · Definition tarjimasi. 2 ustun bo'lsa — So'z · Definition.
        </p>

        {lastPaste && lastPaste.parsed.roles.length > 1 && (
          <div className="card space-y-2 p-3">
            <div className="text-xs font-medium text-slate-500">Oxirgi joylangan jadval ustunlari (kerak bo'lsa o'zgartiring):</div>
            <div className="flex flex-wrap gap-2">
              {lastPaste.parsed.roles.map((role, c) => (
                <label key={c} className="flex min-w-40 flex-1 flex-col gap-1 text-xs">
                  <span className="truncate text-slate-500" title={lastPaste.parsed.rows[0]?.[c]}>
                    {c + 1}-ustun: «{lastPaste.parsed.rows[0]?.[c]?.slice(0, 24) || '…'}»
                  </span>
                  <select className="input !py-1.5" value={role} onChange={(e) => remap(c, e.target.value as ColumnRole)}>
                    {(Object.keys(ROLE_LABELS) as ColumnRole[]).map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 3. Qo'lda */}
      <section className="space-y-3">
        <h2 className="font-semibold">Qo'lda qo'shish</h2>
        <form onSubmit={addManual} className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_2fr_2fr_auto]">
          <input id="manual-word" className="input" placeholder="So'z" value={manual.word} onChange={(e) => setManual({ ...manual, word: e.target.value })} />
          <input className="input" placeholder="So'z tarjimasi" value={manual.wordTranslation} onChange={(e) => setManual({ ...manual, wordTranslation: e.target.value })} />
          <input className="input" placeholder="Definition (inglizcha)" value={manual.definition} onChange={(e) => setManual({ ...manual, definition: e.target.value })} />
          <input className="input" placeholder="Definition tarjimasi" value={manual.definitionTranslation} onChange={(e) => setManual({ ...manual, definitionTranslation: e.target.value })} />
          <button className="btn-outline" disabled={!manual.word.trim()}>
            <Plus size={16} /> Ro'yxatga
          </button>
        </form>
      </section>

      {/* 4. Ko'rib chiqish */}
      {rows.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">
              Ko'rib chiqish <span className="text-sm font-normal text-slate-500">({validRows.length} ta so'z)</span>
            </h2>
            <div className="flex flex-wrap gap-2">
              <button className="btn-ghost" onClick={() => setRows([])}>
                Tozalash
              </button>
              <button className="btn-outline" onClick={runAi} disabled={!!aiBusy || !missing}>
                {aiBusy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} className="text-amber-500" />}
                {aiBusy ? `AI tarjima qilmoqda… ${aiBusy[0]}/${aiBusy[1]}` : `AI bilan tarjima qilish${missing ? ` (${missing})` : ''}`}
              </button>
            </div>
          </div>

          <div className="card overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500 dark:bg-slate-800/50">
                <tr>
                  <th className="w-8 px-2 py-2">#</th>
                  {FIELDS.map((f) => (
                    <th key={f} className="px-2 py-2 font-medium">
                      {ROLE_LABELS[f]}
                    </th>
                  ))}
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.key} className="border-t border-slate-100 align-top dark:border-slate-800">
                    <td className="px-2 py-2 text-xs text-slate-400">{i + 1}</td>
                    {FIELDS.map((f) => (
                      <td key={f} className="p-1">
                        <textarea
                          rows={f.startsWith('definition') ? 2 : 1}
                          className={`w-full resize-y rounded-lg border border-transparent bg-transparent px-2 py-1 outline-none hover:border-slate-200 focus:border-brand-400 dark:hover:border-slate-700 ${
                            r.ai.includes(f) ? '!bg-amber-100/70 dark:!bg-amber-500/15' : ''
                          } ${f === 'word' ? 'font-medium' : ''} ${f === 'word' && !r.word.trim() ? '!border-rose-300' : ''}`}
                          value={r[f]}
                          title={r.ai.includes(f) ? "AI to'ldirgan — tekshiring" : undefined}
                          onChange={(e) => setCell(r.key, f, e.target.value)}
                        />
                      </td>
                    ))}
                    <td className="p-1">
                      <button className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10" onClick={() => removeRow(r.key)} title="Qatorni o'chirish">
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end">
            <button className="btn-primary" onClick={startSave} disabled={saving || !validRows.length}>
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
              Lesson {lesson} ga saqlash ({validRows.length})
            </button>
          </div>
        </section>
      )}

      {/* Dublikatlar */}
      <Modal
        open={!!dups}
        onClose={() => setDups(null)}
        size="lg"
        title={`Takrorlangan so'zlar (${dups?.length ?? 0})`}
        footer={
          <>
            <button className="btn-ghost" onClick={() => setDups(null)}>
              Orqaga
            </button>
            <button className="btn-primary" disabled={saving} onClick={() => dups && doSave(validRows, dups)}>
              {saving && <Loader2 size={16} className="animate-spin" />} Davom etish
            </button>
          </>
        }
      >
        {dups && (
          <div className="space-y-3 text-sm">
            <p className="text-slate-500">Bu so'zlar Lesson {lesson} da allaqachon bor yoki ro'yxatda takrorlangan. Har biri uchun nima qilishni tanlang:</p>
            <div className="flex flex-wrap gap-2">
              <span className="text-xs text-slate-500">Hammasiga:</span>
              {(['skip', 'add', 'overwrite'] as DupAction[]).map((a) => (
                <button key={a} className="btn-outline !px-2.5 !py-1 text-xs" onClick={() => setDups(dups.map((d) => ({ ...d, action: a === 'overwrite' && d.inBatch ? 'skip' : a })))}>
                  {a === 'skip' ? "O'tkazib yuborish" : a === 'add' ? "Qo'shish" : 'Ustiga yozish'}
                </button>
              ))}
            </div>
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {dups.map((d, n) => (
                <li key={d.index} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <div className="font-medium">{validRows[d.index]?.word}</div>
                    <div className="truncate text-xs text-slate-500">
                      {d.inBatch ? "Joylangan ro'yxatda ikki marta uchradi" : `Mavjud: ${d.existingText || '—'}`}
                    </div>
                  </div>
                  <select
                    className="input !w-auto !py-1.5"
                    value={d.action}
                    onChange={(e) => setDups(dups.map((x, k) => (k === n ? { ...x, action: e.target.value as DupAction } : x)))}
                  >
                    <option value="skip">O'tkazib yuborish</option>
                    <option value="add">Qo'shish (ikkalasi qoladi)</option>
                    {!d.inBatch && <option value="overwrite">Ustiga yozish</option>}
                  </select>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Modal>
    </div>
  )
}
