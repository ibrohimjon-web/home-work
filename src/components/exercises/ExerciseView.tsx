import { useMemo, useState } from 'react'
import { Check, Eye, Loader2, RotateCcw, Sparkles, X } from 'lucide-react'
import type { Exercise, ExerciseItem } from '@/types/exercise'

/** Javoblarni solishtirish: katta-kichik harf, ortiqcha probel, tirnoq turlari va oxirgi tinish belgisi hisobga olinmaydi */
export function normAnswer(s: string) {
  return s
    .toLowerCase()
    .replace(/[‘’ʻʼ`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .replace(/^[\s"']+|[\s.!?,;:"']+$/g, '')
    .trim()
}

/**
 * Bir nechta bo'sh joyli gapda javob qismlari "|" bilan ajratiladi: "is working|isn't".
 * Har bir qism alohida tekshiriladi; alternatives — xuddi shu formatdagi boshqa to'g'ri variantlar.
 */
export function isCorrect(item: ExerciseItem, given: string) {
  const all = [item.answer, ...(item.alternatives ?? [])]
  if (item.answer.includes('|')) {
    const parts = given.split('|')
    const n = item.answer.split('|').length
    if (parts.length < n) return false
    return Array.from({ length: n }, (_, k) => {
      const g = normAnswer(parts[k] ?? '')
      return !!g && all.some((a) => normAnswer(a.split('|')[k] ?? '') === g)
    }).every(Boolean)
  }
  const g = normAnswer(given)
  if (!g) return false
  return all.some((a) => normAnswer(a) === g)
}

/** Javobni ko'rsatish uchun: "a|b" → "a … b" */
export const showAnswer = (a: string) => a.split('|').join(' … ')

/** Deterministik aralashtirish (har renderda bir xil tartib) */
function seededShuffle<T>(arr: T[], seed: number): T[] {
  const a = [...arr]
  let s = seed || 1
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280
    const j = Math.floor((s / 233280) * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const KIND_LABEL: Record<Exercise['kind'], string> = {
  gap: "Bo'sh joyni to'ldiring",
  choice: 'Variantni tanlang',
  truefalse: 'True / False',
  match: 'Moslashtiring',
  short: 'Qisqa javob',
  correct: "Xatoni tuzating",
}

/** Ochiq savollarni baholovchi (masalan AI) */
export type ShortGrader = (items: Array<{ question: string; expected: string; answer: string }>) => Promise<Array<{ ok: boolean; comment: string }>>

export interface ExerciseResult {
  correct: number
  total: number
}

export function ExerciseView({
  exercise,
  index,
  onChecked,
  grader,
}: {
  exercise: Exercise
  index?: number
  onChecked?: (r: ExerciseResult) => void
  grader?: ShortGrader
}) {
  const { kind, items } = exercise
  const [answers, setAnswers] = useState<string[]>(() => items.map(() => ''))
  const [checked, setChecked] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [grades, setGrades] = useState<Array<{ ok: boolean; comment: string }> | null>(null)
  const [grading, setGrading] = useState(false)
  const [gradeErr, setGradeErr] = useState<string | null>(null)

  const matchOptions = useMemo(
    () => (kind === 'match' ? seededShuffle(items.map((i) => i.answer), items.length * 7 + (index ?? 0)) : []),
    [kind, items, index],
  )

  const set = (i: number, v: string) => {
    setAnswers((a) => a.map((x, k) => (k === i ? v : x)))
    if (checked) setChecked(false)
    if (grades) setGrades(null)
  }

  const aiGraded = kind === 'short' && !!grader
  const gradable = kind !== 'short' || (aiGraded && !!grades)
  const results = items.map((it, i) => (kind === 'short' ? !!grades?.[i]?.ok : isCorrect(it, answers[i])))
  const score = results.filter(Boolean).length

  async function check() {
    if (aiGraded) {
      setGrading(true)
      setGradeErr(null)
      try {
        const g = await grader!(items.map((it, i) => ({ question: it.prompt, expected: it.answer, answer: answers[i] })))
        setGrades(g)
        setChecked(true)
        onChecked?.({ correct: g.filter((x) => x.ok).length, total: items.length })
      } catch (e) {
        setGradeErr(e instanceof Error ? e.message : String(e))
      } finally {
        setGrading(false)
      }
      return
    }
    setChecked(true)
    onChecked?.({ correct: score, total: items.length })
  }
  function reset() {
    setAnswers(items.map(() => ''))
    setChecked(false)
    setRevealed(false)
    setGrades(null)
  }

  const state = (i: number): 'ok' | 'bad' | null => (checked && gradable ? (results[i] ? 'ok' : 'bad') : null)
  const ring = (i: number) =>
    state(i) === 'ok'
      ? '!border-emerald-500 !bg-emerald-50 dark:!bg-emerald-500/10'
      : state(i) === 'bad'
        ? '!border-rose-500 !bg-rose-50 dark:!bg-rose-500/10'
        : ''

  const Correction = ({ i }: { i: number }) =>
    (checked && gradable && !results[i]) || revealed ? (
      <div className="mt-1 text-xs">
        <span className="font-medium text-emerald-700 dark:text-emerald-400">✓ {showAnswer(items[i].answer)}</span>
        {items[i].explanation && <span className="text-slate-500"> — {items[i].explanation}</span>}
      </div>
    ) : null

  return (
    <section className="card space-y-4 p-5">
      <header className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
            {index !== undefined ? `${index + 1}. ` : ''}
            {KIND_LABEL[kind]}
          </span>
          {exercise.aiAnswers && (
            <span className="chip bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" title="Javoblar AI tomonidan tuzilgan">
              <Sparkles size={12} /> AI javobi
            </span>
          )}
        </div>
        {exercise.title && <h3 className="font-semibold">{exercise.title}</h3>}
        <p className="text-sm text-slate-600 dark:text-slate-400">{exercise.instruction}</p>
      </header>

      {exercise.wordBank && exercise.wordBank.length > 0 && (
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
          {exercise.wordBank.map((w) => (
            <span
              key={w}
              className={`chip border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 ${
                answers.some((a) => normAnswer(a) === normAnswer(w)) ? 'line-through opacity-50' : ''
              }`}
            >
              {w}
            </span>
          ))}
        </div>
      )}

      <ol className="space-y-3">
        {items.map((it, i) => (
          <li key={i} className="flex gap-2 text-sm">
            <span className="mt-1.5 w-5 shrink-0 text-right text-slate-400">{i + 1}.</span>
            <div className="min-w-0 flex-1">
              {kind === 'gap' && <GapPrompt prompt={it.prompt} value={answers[i]} onChange={(v) => set(i, v)} cls={ring(i)} />}

              {kind === 'correct' && (
                <>
                  <p className="mb-1.5 text-slate-700 line-through decoration-rose-400/60 dark:text-slate-300">{it.prompt}</p>
                  <input className={`input ${ring(i)}`} placeholder="To'g'ri gapni yozing" value={answers[i]} onChange={(e) => set(i, e.target.value)} />
                </>
              )}

              {kind === 'short' && (
                <>
                  <p className="mb-1.5">{it.prompt}</p>
                  <textarea className="input" rows={2} value={answers[i]} onChange={(e) => set(i, e.target.value)} placeholder="Javobingiz" />
                </>
              )}

              {(kind === 'choice' || kind === 'truefalse') && (
                <>
                  <p className="mb-2">{it.prompt}</p>
                  <div className="flex flex-wrap gap-2">
                    {(kind === 'truefalse' ? ['True', 'False'] : (it.options ?? [])).map((o) => {
                      const selected = normAnswer(answers[i]) === normAnswer(o)
                      const isAns = normAnswer(o) === normAnswer(it.answer)
                      return (
                        <button
                          key={o}
                          type="button"
                          onClick={() => set(i, o)}
                          className={`rounded-xl border px-3 py-1.5 text-left transition ${
                            selected
                              ? checked
                                ? isAns
                                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/15'
                                  : 'border-rose-500 bg-rose-50 dark:bg-rose-500/15'
                                : 'border-brand-500 bg-brand-50 dark:bg-brand-500/15'
                              : (checked || revealed) && isAns
                                ? 'border-emerald-400 border-dashed'
                                : 'border-slate-200 hover:border-brand-300 dark:border-slate-700'
                          }`}
                        >
                          {o}
                        </button>
                      )
                    })}
                  </div>
                </>
              )}

              {kind === 'match' && (
                <div className="grid items-center gap-2 sm:grid-cols-[1fr_1fr]">
                  <span className="font-medium">{it.prompt}</span>
                  <select className={`input !py-1.5 ${ring(i)}`} value={answers[i]} onChange={(e) => set(i, e.target.value)}>
                    <option value="">— tanlang —</option>
                    {matchOptions.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {kind === 'short' ? (
                <>
                  {grades?.[i] && (
                    <div className={`mt-1 text-xs ${grades[i].ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {grades[i].ok ? '✓ ' : '✗ '}
                      {grades[i].comment}
                    </div>
                  )}
                  {(checked || revealed) && <div className="mt-1 text-xs text-slate-500">Namunaviy javob: {it.answer}</div>}
                </>
              ) : (
                <Correction i={i} />
              )}
            </div>
            {checked && gradable && (
              <span className="mt-1.5 shrink-0">{results[i] ? <Check size={18} className="text-emerald-600" /> : <X size={18} className="text-rose-600" />}</span>
            )}
          </li>
        ))}
      </ol>

      <footer className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
        <button className="btn-primary" onClick={check} disabled={grading}>
          {grading ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} {grading ? 'AI baholamoqda…' : 'Tekshirish'}
        </button>
        <button className="btn-outline" onClick={() => setRevealed((v) => !v)}>
          <Eye size={16} /> {revealed ? 'Javoblarni yashirish' : "Javoblarni ko'rsatish"}
        </button>
        <button className="btn-ghost" onClick={reset}>
          <RotateCcw size={16} /> Qayta
        </button>
        {checked && gradable && (
          <span className={`ml-auto text-sm font-semibold ${score === items.length ? 'text-emerald-600' : 'text-slate-600 dark:text-slate-300'}`}>
            {score} / {items.length}
          </span>
        )}
      </footer>
      {gradeErr && <p className="text-sm text-rose-600">{gradeErr}</p>}
    </section>
  )
}

/** "She ___ to school." → gap ichida input. Bir nechta ___ bo'lsa — har biriga alohida input (qiymat "a|b") */
function GapPrompt({ prompt, value, onChange, cls }: { prompt: string; value: string; onChange: (v: string) => void; cls: string }) {
  const parts = prompt.split(/_{2,}/)
  const blanks = Math.max(1, parts.length - 1)
  const values = value.split('|')
  const input = (k: number) => (
    <input
      key={k}
      className={`mx-1 inline-block w-36 rounded-lg border border-slate-300 bg-white px-2 py-0.5 align-baseline outline-none focus:border-brand-500 dark:border-slate-600 dark:bg-slate-900 ${cls}`}
      value={values[k] ?? ''}
      onChange={(e) => {
        const next = Array.from({ length: blanks }, (_, j) => (j === k ? e.target.value.replace(/\|/g, '') : (values[j] ?? '')))
        onChange(blanks > 1 ? next.join('|') : next[0])
      }}
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
    />
  )
  if (parts.length < 2)
    return (
      <p className="leading-8">
        {prompt} {input(0)}
      </p>
    )
  return (
    <p className="leading-8">
      {parts.map((p, k) => (
        <span key={k}>
          {p}
          {k < blanks && input(k)}
        </span>
      ))}
    </p>
  )
}
