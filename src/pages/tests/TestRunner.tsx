import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Check, Clock, X } from 'lucide-react'
import { SpeakButton } from '@/components/ui/SpeakButton'
import { checkTyped, shuffle } from '@/services/tests'
import { normWord } from '@/services/definitions'
import type { Answer, ChoiceQuestion, MatchQuestion, Question, TypeQuestion } from '@/types/test'

const TITLES: Record<Question['type'], string> = {
  w2d: "Bu so'zning definitioni qaysi?",
  d2w: "Bu definition qaysi so'zga tegishli?",
  w2t: "Bu so'zning tarjimasi qaysi?",
  t2w: "Bu tarjima qaysi so'z?",
  typeDef: "Definitionga mos so'zni yozing",
  match: "So'zlarni moslashtiring",
  gap: "Bo'sh joyga mos so'zni tanlang",
}

export function formatTime(ms: number) {
  const s = Math.floor(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function TestRunner({
  questions,
  feedback,
  onFinish,
  onQuit,
}: {
  questions: Question[]
  feedback: 'each' | 'end'
  onFinish: (answers: Answer[], durationMs: number) => void
  onQuit: () => void
}) {
  const [idx, setIdx] = useState(0)
  const [answers, setAnswers] = useState<Answer[]>([])
  const [shown, setShown] = useState(false) // 'each' rejimida javob ko'rsatildi
  const start = useRef(Date.now())
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const q = questions[idx]
  const answered = answers[idx]

  function submit(a: Answer) {
    const next = [...answers]
    next[idx] = a
    setAnswers(next)
    if (feedback === 'each') setShown(true)
    else advance(next)
  }

  function advance(list = answers) {
    setShown(false)
    if (idx + 1 >= questions.length) onFinish(list, Date.now() - start.current)
    else setIdx(idx + 1)
  }

  // Enter — keyingi savol
  useEffect(() => {
    if (!shown) return
    const onKey = (e: KeyboardEvent) => e.key === 'Enter' && advance()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center gap-3 text-sm">
        <button className="btn-ghost !px-2 !py-1 text-slate-500" onClick={onQuit}>
          <X size={16} /> To'xtatish
        </button>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${(idx / questions.length) * 100}%` }} />
        </div>
        <span className="tabular-nums text-slate-500">
          {idx + 1}/{questions.length}
        </span>
        <span className="flex items-center gap-1 tabular-nums text-slate-500">
          <Clock size={14} /> {formatTime(now - start.current)}
        </span>
      </div>

      <div className="card space-y-5 p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-medium text-slate-500">{TITLES[q.type]}</h2>
          {'word' in q && <span className="chip bg-slate-100 text-slate-500 dark:bg-slate-800">{q.word.label}</span>}
        </div>
        {q.kind === 'choice' && <ChoiceView key={idx} q={q} shown={shown} answered={answered} onAnswer={submit} />}
        {q.kind === 'type' && <TypeView key={idx} q={q} shown={shown} answered={answered} onAnswer={submit} />}
        {q.kind === 'match' && <MatchView key={idx} q={q} shown={shown} onAnswer={submit} />}

        {shown && answered && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <span className={`flex items-center gap-1.5 font-semibold ${answered.score === 1 ? 'text-emerald-600' : answered.score > 0 ? 'text-amber-600' : 'text-rose-600'}`}>
              {answered.score === 1 ? <Check size={18} /> : <X size={18} />}
              {answered.score === 1 ? "To'g'ri!" : answered.score > 0 ? `Qisman: ${Math.round(answered.score * 100)}%` : "Noto'g'ri"}
            </span>
            <button className="btn-primary" onClick={() => advance()} autoFocus>
              {idx + 1 >= questions.length ? 'Natijani ko‘rish' : 'Keyingi'} <ArrowRight size={16} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function ChoiceView({ q, shown, answered, onAnswer }: { q: ChoiceQuestion; shown: boolean; answered?: Answer; onAnswer: (a: Answer) => void }) {
  const big = q.type === 'w2d' || q.type === 'w2t'
  // 1-4 raqam tugmalari bilan tanlash
  useEffect(() => {
    if (shown) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea')) return
      const n = Number(e.key)
      if (n >= 1 && n <= q.options.length) pick(q.options[n - 1])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  function pick(o: string) {
    if (shown) return
    const ok = normWord(o) === normWord(q.answer)
    onAnswer({ score: ok ? 1 : 0, given: o, wrongKeys: ok ? [] : [q.word.key] })
  }
  return (
    <div className="space-y-4">
      <div className={`flex items-start gap-2 ${big ? 'text-2xl font-bold' : 'text-lg leading-relaxed'}`}>
        <span className="min-w-0 flex-1">{q.type === 'gap' ? <GapText text={q.prompt} /> : q.prompt}</span>
        {(q.type === 'w2d' || q.type === 'w2t') && <SpeakButton text={q.prompt} size={20} />}
      </div>
      <div className="grid gap-2">
        {q.options.map((o, i) => {
          const isAns = normWord(o) === normWord(q.answer)
          const chosen = answered && answered.given === o
          return (
            <button
              key={o}
              disabled={shown}
              onClick={() => pick(o)}
              className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-left transition ${
                shown && isAns
                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/15'
                  : shown && chosen
                    ? 'border-rose-500 bg-rose-50 dark:bg-rose-500/15'
                    : 'border-slate-200 hover:border-brand-400 hover:bg-brand-50/50 dark:border-slate-700 dark:hover:bg-brand-500/10'
              }`}
            >
              <span className="grid size-6 shrink-0 place-items-center rounded-md bg-slate-100 text-xs font-semibold text-slate-500 dark:bg-slate-800">{i + 1}</span>
              <span>{o}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function GapText({ text }: { text: string }) {
  const parts = text.split(/_{3,}/)
  return (
    <>
      {parts[0]}
      <span className="mx-1 inline-block min-w-20 border-b-2 border-brand-500 align-baseline" />
      {parts.slice(1).join('')}
    </>
  )
}

function TypeView({ q, shown, answered, onAnswer }: { q: TypeQuestion; shown: boolean; answered?: Answer; onAnswer: (a: Answer) => void }) {
  const [v, setV] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => ref.current?.focus(), [])
  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (shown || !v.trim()) return
    const ok = checkTyped(v, q.answer)
    onAnswer({ score: ok ? 1 : 0, given: v, wrongKeys: ok ? [] : [q.word.key] })
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-lg leading-relaxed">{q.prompt}</p>
      <p className="text-sm text-slate-500">
        {q.answer.split(/\s+/).length > 1 ? `${q.answer.split(/\s+/).length} ta so'z, ` : ''}
        {q.answer.replace(/\s/g, '').length} harf
      </p>
      <div className="flex gap-2">
        <input
          ref={ref}
          className={`input text-lg ${shown ? (answered?.score ? '!border-emerald-500' : '!border-rose-500') : ''}`}
          value={v}
          onChange={(e) => setV(e.target.value)}
          disabled={shown}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          placeholder="So'zni yozing"
        />
        {!shown && (
          <button className="btn-primary" disabled={!v.trim()}>
            Javob
          </button>
        )}
      </div>
      {shown && !answered?.score && (
        <p className="text-sm">
          To'g'ri javob: <b className="text-emerald-700 dark:text-emerald-400">{q.answer}</b>
        </p>
      )}
    </form>
  )
}

function MatchView({ q, shown, onAnswer }: { q: MatchQuestion; shown: boolean; onAnswer: (a: Answer) => void }) {
  const rights = useMemo(() => shuffle(q.pairs.map((p) => p.right)), [q])
  const [sel, setSel] = useState<Record<string, string>>({})
  const [activeLeft, setActiveLeft] = useState<string | null>(null)
  const usedRights = new Set(Object.values(sel))

  function pickRight(r: string) {
    if (shown || !activeLeft) return
    const next = { ...sel }
    for (const k of Object.keys(next)) if (next[k] === r) delete next[k]
    next[activeLeft] = r
    setSel(next)
    const nextLeft = q.pairs.find((p) => !next[p.word.key])
    setActiveLeft(nextLeft?.word.key ?? null)
  }

  function submit() {
    const wrong = q.pairs.filter((p) => sel[p.word.key] !== p.right)
    onAnswer({ score: (q.pairs.length - wrong.length) / q.pairs.length, given: sel, wrongKeys: wrong.map((p) => p.word.key) })
  }

  useEffect(() => setActiveLeft(q.pairs[0]?.word.key ?? null), [q])

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">Chapdan so'zni, o'ngdan unga mos {q.rightLabel.toLowerCase()}ni bosing.</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <ul className="space-y-2">
          {q.pairs.map((p, i) => {
            const chosen = sel[p.word.key]
            const ok = shown && chosen === p.right
            return (
              <li key={p.word.key}>
                <button
                  disabled={shown}
                  onClick={() => setActiveLeft(p.word.key)}
                  className={`w-full rounded-xl border px-3 py-2 text-left text-sm transition ${
                    shown
                      ? ok
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/15'
                        : 'border-rose-500 bg-rose-50 dark:bg-rose-500/15'
                      : activeLeft === p.word.key
                        ? 'border-brand-500 ring-2 ring-brand-500/30'
                        : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="font-semibold">
                    {String.fromCharCode(65 + i)}. {p.left}
                  </div>
                  {chosen && <div className="mt-0.5 line-clamp-2 text-xs text-slate-500">→ {chosen}</div>}
                  {shown && !ok && <div className="mt-0.5 text-xs text-emerald-700 dark:text-emerald-400">✓ {p.right}</div>}
                </button>
              </li>
            )
          })}
        </ul>
        <ul className="space-y-2">
          {rights.map((r) => (
            <li key={r}>
              <button
                disabled={shown || !activeLeft}
                onClick={() => pickRight(r)}
                className={`w-full rounded-xl border px-3 py-2 text-left text-sm transition ${
                  usedRights.has(r) ? 'border-slate-200 opacity-50 dark:border-slate-700' : 'border-slate-200 hover:border-brand-400 dark:border-slate-700'
                }`}
              >
                {r}
              </button>
            </li>
          ))}
        </ul>
      </div>
      {!shown && (
        <div className="flex justify-end">
          <button className="btn-primary" onClick={submit} disabled={Object.keys(sel).length < q.pairs.length}>
            Tekshirish ({Object.keys(sel).length}/{q.pairs.length})
          </button>
        </div>
      )}
    </div>
  )
}
