import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Flame, History, Loader2, Play, Trash2 } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { useApp } from '@/context/AppProvider'
import { useUi } from '@/context/UiProvider'
import { useDefinitions } from '@/services/definitions'
import { SECTION_ORDER, useDestinationUnits, useDestinationWords } from '@/services/destination'
import {
  buildPool,
  deleteTestResult,
  ensureGapSentences,
  generateQuestions,
  mostMissed,
  questionWords,
  saveTestResult,
  scoreSummary,
  shuffle,
  useTestResults,
  type GapMap,
} from '@/services/tests'
import { QUESTION_TYPES, type Answer, type Question, type QuestionType, type TestConfig } from '@/types/test'
import { TestRunner, formatTime } from './TestRunner'
import { TestResult } from './TestResult'

const DEFAULT: TestConfig = {
  sourceMode: 'all',
  lessons: [],
  includeDestination: false,
  destUnits: [],
  destSections: [],
  onlyDestination: false,
  count: 20,
  shuffle: true,
  types: ['w2d', 'd2w', 'w2t', 't2w'],
  feedback: 'each',
}

function loadCfg(): TestConfig {
  try {
    const s = localStorage.getItem('test-config')
    return s ? { ...DEFAULT, ...JSON.parse(s), onlyKeys: undefined } : DEFAULT
  } catch {
    return DEFAULT
  }
}

type Phase = 'setup' | 'preparing' | 'running' | 'result'

export default function TestsHome() {
  const [params] = useSearchParams()
  const { lessons } = useApp()
  const { items: defs } = useDefinitions()
  const { items: destWords } = useDestinationWords()
  const { items: destUnits } = useDestinationUnits()
  const { items: results } = useTestResults()
  const { toast, confirm } = useUi()

  const [cfg, setCfg] = useState<TestConfig>(() => {
    const c = loadCfg()
    const l = Number(params.get('lesson'))
    return l ? { ...c, sourceMode: 'one', lessons: [l] } : c
  })
  useEffect(() => {
    try {
      localStorage.setItem('test-config', JSON.stringify({ ...cfg, onlyKeys: undefined }))
    } catch {
      /* ignore */
    }
  }, [cfg])

  const [phase, setPhase] = useState<Phase>('setup')
  const [prep, setPrep] = useState('')
  const [questions, setQuestions] = useState<Question[]>([])
  const [answers, setAnswers] = useState<Answer[]>([])
  const [duration, setDuration] = useState(0)
  const [runCfg, setRunCfg] = useState<TestConfig>(cfg)
  const [runKey, setRunKey] = useState(0)

  const defLessons = useMemo(() => [...new Set(defs.map((d) => d.lesson))].sort((a, b) => a - b), [defs])
  const pool = useMemo(() => buildPool(cfg, defs, destWords), [cfg, defs, destWords])
  const missed = useMemo(() => mostMissed(results, 15), [results])
  const history = useMemo(() => [...results].sort((a, b) => b.createdAt - a.createdAt).slice(0, 15), [results])

  const set = (p: Partial<TestConfig>) => setCfg((c) => ({ ...c, ...p }))
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])

  function sourceLabel(c: TestConfig) {
    if (c.onlyKeys) return "Xato qilingan so'zlar"
    const parts: string[] = []
    if (!c.onlyDestination) parts.push(c.sourceMode === 'all' ? 'Hamma lessonlar' : `Lesson ${[...c.lessons].sort((a, b) => a - b).join(', ')}`)
    if (c.includeDestination || c.onlyDestination) parts.push(`Destination${c.destUnits.length ? ` U${[...c.destUnits].sort((a, b) => a - b).join(',')}` : ''}`)
    return parts.join(' + ')
  }

  async function start(c: TestConfig) {
    const p = buildPool(c, defs, destWords)
    if (!p.length) return toast("Tanlangan manbada so'z yo'q", 'error')
    setRunCfg(c)
    setPhase('preparing')
    let words = c.shuffle ? shuffle(p) : p
    // bo'sh joy gaplari faqat testga tushishi mumkin bo'lgan so'zlar uchun tayyorlanadi
    if (c.count > 0) words = words.slice(0, Math.ceil(c.count * 1.6) + 8)
    let gaps: GapMap = new Map()
    if (c.types.includes('gap')) {
      try {
        setPrep("Bo'sh joy uchun gaplar tayyorlanmoqda…")
        gaps = await ensureGapSentences(words, (d, t) => setPrep(`AI gaplar tuzmoqda… ${d}/${t}`))
      } catch (e) {
        toast("Gaplarni tayyorlab bo'lmadi, bu tur o'tkazib yuboriladi: " + (e instanceof Error ? e.message : String(e)), 'error')
      }
    }
    const qs = generateQuestions(words, { ...c, shuffle: false }, gaps)
    if (!qs.length) {
      setPhase('setup')
      return toast(
        "Savol tuzib bo'lmadi: tanlangan turlar uchun so'zlarda ma'lumot yetarli emas (masalan Destination so'zlarida definition yo'q — tarjima yoki bo'sh joy turlarini tanlang).",
        'error',
      )
    }
    setQuestions(qs)
    setAnswers([])
    setRunKey((k) => k + 1)
    setPhase('running')
  }

  async function finish(ans: Answer[], ms: number) {
    setAnswers(ans)
    setDuration(ms)
    setPhase('result')
    const s = scoreSummary(questions, ans)
    const mistakes = new Map<string, { key: string; word: string; translation: string }>()
    questions.forEach((q, i) => {
      const wrong = new Set(ans[i]?.wrongKeys ?? [])
      for (const w of questionWords(q)) if (wrong.has(w.key)) mistakes.set(w.key, { key: w.key, word: w.word, translation: w.translation })
    })
    try {
      await saveTestResult({
        durationMs: ms,
        total: s.total,
        correct: s.correct,
        percent: s.percent,
        sourceLabel: sourceLabel(runCfg),
        types: runCfg.types,
        mistakes: [...mistakes.values()],
        words: [...new Set(questions.flatMap((q) => questionWords(q).map((w) => w.key)))],
      })
    } catch (e) {
      toast('Natijani saqlab bo‘lmadi: ' + (e instanceof Error ? e.message : String(e)), 'error')
    }
  }

  function retryMistakes() {
    const keys = [...new Set(answers.flatMap((a) => a?.wrongKeys ?? []))]
    void start({ ...runCfg, sourceMode: 'all', includeDestination: true, destUnits: [], destSections: [], onlyDestination: false, onlyKeys: keys, count: 0 })
  }

  function testMissed() {
    void start({ ...cfg, sourceMode: 'all', includeDestination: true, destUnits: [], destSections: [], onlyDestination: false, onlyKeys: missed.map((m) => m.key), count: 0 })
  }

  if (phase === 'preparing')
    return (
      <div className="flex flex-col items-center gap-3 py-24 text-slate-500">
        <Loader2 size={28} className="animate-spin text-brand-500" />
        {prep || 'Test tayyorlanmoqda…'}
      </div>
    )
  if (phase === 'running')
    return <TestRunner key={runKey} questions={questions} feedback={runCfg.feedback} onFinish={finish} onQuit={() => setPhase('setup')} />
  if (phase === 'result')
    return (
      <TestResult
        questions={questions}
        answers={answers}
        durationMs={duration}
        onRetryMistakes={retryMistakes}
        onRestart={() => {
          setQuestions(shuffle(questions))
          setAnswers([])
          setRunKey((k) => k + 1)
          setPhase('running')
        }}
        onNew={() => setPhase('setup')}
      />
    )

  const avg = results.length ? Math.round(results.reduce((s, r) => s + r.percent, 0) / results.length) : null

  return (
    <div className="space-y-6">
      <PageHeader title="Testlar" subtitle={`${results.length} ta test ishlangan${avg !== null ? ` · o'rtacha ${avg}%` : ''}`} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        {/* Sozlamalar */}
        <section className="card space-y-6 p-5">
          <div className="space-y-3">
            <h2 className="font-semibold">1. Manba</h2>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['all', 'Hamma lessonlar'],
                  ['one', 'Bitta lesson'],
                  ['many', 'Bir nechta lesson'],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  className={cfg.sourceMode === m && !cfg.onlyDestination ? 'btn-primary !py-1.5' : 'btn-outline !py-1.5'}
                  onClick={() => set({ sourceMode: m, onlyDestination: false, lessons: m === 'one' ? cfg.lessons.slice(0, 1) : cfg.lessons })}
                >
                  {label}
                </button>
              ))}
              <button className={cfg.onlyDestination ? 'btn-primary !py-1.5' : 'btn-outline !py-1.5'} onClick={() => set({ onlyDestination: true, includeDestination: true })}>
                Faqat Destination
              </button>
            </div>

            {!cfg.onlyDestination && cfg.sourceMode !== 'all' && (
              <div className="flex flex-wrap gap-1.5">
                {(defLessons.length ? defLessons : lessons.map((l) => l.number)).map((n) => {
                  const on = cfg.lessons.includes(n)
                  const count = defs.filter((d) => d.lesson === n).length
                  return (
                    <button
                      key={n}
                      className={`rounded-lg border px-2.5 py-1 text-sm ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 dark:border-slate-700'}`}
                      onClick={() => set({ lessons: cfg.sourceMode === 'one' ? [n] : toggle(cfg.lessons, n) })}
                      title={`${count} ta so'z`}
                    >
                      L{n} <span className="text-xs opacity-70">({count})</span>
                    </button>
                  )
                })}
              </div>
            )}

            {!cfg.onlyDestination && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="accent-brand-600" checked={cfg.includeDestination} onChange={(e) => set({ includeDestination: e.target.checked })} />
                Destination so'zlarini ham qo'shish
              </label>
            )}

            {(cfg.includeDestination || cfg.onlyDestination) && (
              <div className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/40">
                <div className="text-xs font-medium text-slate-500">Destination unitlari (hech biri tanlanmasa — hammasi)</div>
                <div className="flex flex-wrap gap-1.5">
                  {[...destUnits]
                    .sort((a, b) => a.unit - b.unit)
                    .map((u) => (
                      <button
                        key={u.id}
                        className={`rounded-lg border px-2.5 py-1 text-sm ${cfg.destUnits.includes(u.unit) ? 'border-amber-500 bg-amber-500 text-white' : 'border-slate-200 dark:border-slate-700'}`}
                        onClick={() => set({ destUnits: toggle(cfg.destUnits, u.unit) })}
                        title={u.title}
                      >
                        U{u.unit}
                      </button>
                    ))}
                </div>
                <div className="text-xs font-medium text-slate-500">Sarlavhalar</div>
                <div className="flex flex-wrap gap-1.5">
                  {SECTION_ORDER.map((s) => (
                    <button
                      key={s}
                      className={`rounded-lg border px-2.5 py-1 text-xs ${cfg.destSections.includes(s) ? 'border-amber-500 bg-amber-500 text-white' : 'border-slate-200 dark:border-slate-700'}`}
                      onClick={() => set({ destSections: toggle(cfg.destSections, s) })}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <p className="text-sm text-slate-500">
              Tanlangan to'plamda: <b className="text-slate-800 dark:text-slate-200">{pool.length}</b> ta so'z
            </p>
          </div>

          <div className="space-y-3">
            <h2 className="font-semibold">2. Savollar soni</h2>
            <div className="flex flex-wrap gap-2">
              {[10, 20, 50, 0].map((n) => (
                <button key={n} className={cfg.count === n ? 'btn-primary !py-1.5' : 'btn-outline !py-1.5'} onClick={() => set({ count: n })}>
                  {n || 'Hammasi'}
                </button>
              ))}
              <label className="ml-2 flex items-center gap-2 text-sm">
                <input type="checkbox" className="accent-brand-600" checked={cfg.shuffle} onChange={(e) => set({ shuffle: e.target.checked })} />
                Aralashtirish
              </label>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="font-semibold">3. Test turlari</h2>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {QUESTION_TYPES.map((t) => {
                const on = cfg.types.includes(t.id)
                return (
                  <label
                    key={t.id}
                    className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 text-sm transition ${on ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10' : 'border-slate-200 dark:border-slate-700'}`}
                  >
                    <input type="checkbox" className="mt-0.5 accent-brand-600" checked={on} onChange={() => set({ types: toggle(cfg.types, t.id as QuestionType) })} />
                    <span>
                      <span className="font-medium">{t.label}</span>
                      <span className="block text-xs text-slate-500">{t.hint}</span>
                    </span>
                  </label>
                )
              })}
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="font-semibold">4. Javobni ko'rsatish</h2>
            <div className="flex flex-wrap gap-2">
              <button className={cfg.feedback === 'each' ? 'btn-primary !py-1.5' : 'btn-outline !py-1.5'} onClick={() => set({ feedback: 'each' })}>
                Har savoldan keyin
              </button>
              <button className={cfg.feedback === 'end' ? 'btn-primary !py-1.5' : 'btn-outline !py-1.5'} onClick={() => set({ feedback: 'end' })}>
                Test oxirida
              </button>
            </div>
          </div>

          <button className="btn-primary w-full !py-3 text-base" onClick={() => start(cfg)} disabled={!pool.length || !cfg.types.length}>
            <Play size={18} /> Testni boshlash
          </button>
          {!defs.length && !cfg.onlyDestination && (
            <p className="text-center text-sm text-slate-500">Definitions'da hali so'z yo'q — «Faqat Destination» ni tanlang yoki avval so'z qo'shing.</p>
          )}
        </section>

        {/* Tarix va xatolar */}
        <div className="space-y-6">
          <section className="card space-y-3 p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <Flame size={18} className="text-rose-500" /> Eng ko'p xato qilingan so'zlar
            </h2>
            {missed.length ? (
              <>
                <ul className="space-y-1.5 text-sm">
                  {missed.map((m) => (
                    <li key={m.key} className="flex items-center gap-2">
                      <span className="font-medium">{m.word}</span>
                      <span className="min-w-0 flex-1 truncate text-slate-500">{m.translation}</span>
                      <span className="chip bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">×{m.count}</span>
                    </li>
                  ))}
                </ul>
                <button className="btn-outline w-full" onClick={testMissed}>
                  Shu so'zlardan test
                </button>
              </>
            ) : (
              <p className="text-sm text-slate-500">Hali xato yo'q.</p>
            )}
          </section>

          <section className="card space-y-3 p-5">
            <h2 className="flex items-center gap-2 font-semibold">
              <History size={18} className="text-brand-500" /> Test tarixi
            </h2>
            {history.length ? (
              <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {history.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 py-2">
                    <span
                      className={`w-12 shrink-0 text-right font-semibold tabular-nums ${r.percent >= 85 ? 'text-emerald-600' : r.percent >= 60 ? 'text-amber-600' : 'text-rose-600'}`}
                    >
                      {r.percent}%
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{r.sourceLabel}</div>
                      <div className="text-xs text-slate-500">
                        {new Date(r.createdAt).toLocaleString('uz', { dateStyle: 'short', timeStyle: 'short' })} · {r.correct}/{r.total} · {formatTime(r.durationMs)}
                      </div>
                    </div>
                    <button
                      className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600"
                      title="O'chirish"
                      onClick={async () => {
                        if (await confirm({ title: "Natijani o'chirish", message: "Bu test natijasi tarixdan o'chirilsinmi?", confirmText: "O'chirish", danger: true }))
                          await deleteTestResult(r.id)
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">Hali test ishlanmagan.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
