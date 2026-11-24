import { Check, Clock, RefreshCw, RotateCcw, Settings2, X } from 'lucide-react'
import type { Answer, Question } from '@/types/test'
import { scoreSummary } from '@/services/tests'
import { formatTime } from './TestRunner'

function givenText(q: Question, a?: Answer) {
  if (!a) return '—'
  if (q.kind === 'match') return `${Math.round(a.score * q.pairs.length)}/${q.pairs.length} juft to'g'ri`
  return String(a.given)
}

function correctText(q: Question) {
  if (q.kind === 'match') return q.pairs.map((p) => `${p.left} → ${p.right}`).join('; ')
  return q.answer
}

function questionText(q: Question) {
  if (q.kind === 'match') return `Moslashtirish: ${q.pairs.map((p) => p.left).join(', ')}`
  return q.prompt
}

export function TestResult({
  questions,
  answers,
  durationMs,
  onRetryMistakes,
  onRestart,
  onNew,
}: {
  questions: Question[]
  answers: Answer[]
  durationMs: number
  onRetryMistakes: () => void
  onRestart: () => void
  onNew: () => void
}) {
  const s = scoreSummary(questions, answers)
  const hasMistakes = answers.some((a) => a && a.wrongKeys.length > 0)
  const color = s.percent >= 85 ? 'text-emerald-600' : s.percent >= 60 ? 'text-amber-600' : 'text-rose-600'

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="card flex flex-col items-center gap-2 p-8 text-center">
        <div className={`text-6xl font-bold tabular-nums ${color}`}>{s.percent}%</div>
        <div className="text-lg font-medium">
          {s.correct} / {s.total} to'g'ri
        </div>
        <div className="flex items-center gap-1 text-sm text-slate-500">
          <Clock size={14} /> {formatTime(durationMs)}
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {hasMistakes && (
            <button className="btn-primary" onClick={onRetryMistakes}>
              <RefreshCw size={16} /> Xatolarni qayta ishlash
            </button>
          )}
          <button className="btn-outline" onClick={onRestart}>
            <RotateCcw size={16} /> Shu testni qaytadan
          </button>
          <button className="btn-ghost" onClick={onNew}>
            <Settings2 size={16} /> Yangi test
          </button>
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Javoblar</h2>
        <ol className="card divide-y divide-slate-100 dark:divide-slate-800">
          {questions.map((q, i) => {
            const a = answers[i]
            const ok = a?.score === 1
            return (
              <li key={i} className="flex gap-3 px-4 py-3 text-sm">
                <span className="mt-0.5 shrink-0">{ok ? <Check size={18} className="text-emerald-600" /> : <X size={18} className="text-rose-600" />}</span>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="line-clamp-2 text-slate-700 dark:text-slate-300">
                    <span className="text-slate-400">{i + 1}. </span>
                    {questionText(q)}
                  </div>
                  {!ok && (
                    <>
                      <div className="text-rose-600 dark:text-rose-400">Sizning javobingiz: {givenText(q, a)}</div>
                      <div className="text-emerald-700 dark:text-emerald-400">To'g'ri javob: {correctText(q)}</div>
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      </section>
    </div>
  )
}
