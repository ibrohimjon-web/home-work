import { addDoc, deleteDoc, getDocs, query, serverTimestamp, where, documentId, writeBatch } from 'firebase/firestore'
import { Schema } from 'firebase/ai'
import { firestore } from '@/lib/firebase'
import { createCollectionStore } from '@/lib/collectionStore'
import { blankOut } from '@/lib/highlight'
import { generateJson } from './ai'
import { normWord } from './definitions'
import { userCol, userDoc } from './db'
import type { Definition, DestinationWord } from '@/types'
import type { Answer, MatchQuestion, Question, QuestionType, TestConfig, TestResultDoc, TestWord } from '@/types/test'

// ---------- So'zlar to'plami ----------

export function defToTestWord(d: Definition, topic?: string): TestWord {
  return {
    key: `d:${d.id}`,
    source: 'def',
    word: d.word,
    translation: d.wordTranslation,
    definition: d.definition,
    example: '',
    group: `L${d.lesson}`,
    label: `Lesson ${d.lesson}${topic ? ` · ${topic}` : ''}`,
  }
}

export function destToTestWord(w: DestinationWord): TestWord {
  return {
    key: `x:${w.id}`,
    source: 'dest',
    word: w.word,
    translation: w.translation,
    definition: '',
    example: w.example,
    group: `U${w.unit}:${w.section}`,
    label: `Destination U${w.unit}`,
  }
}

export function buildPool(cfg: TestConfig, defs: Definition[], dest: DestinationWord[]): TestWord[] {
  const pool: TestWord[] = []
  if (!cfg.onlyDestination) {
    const ls = new Set(cfg.lessons)
    for (const d of defs) if (cfg.sourceMode === 'all' || ls.has(d.lesson)) pool.push(defToTestWord(d))
  }
  if (cfg.includeDestination || cfg.onlyDestination) {
    const us = new Set(cfg.destUnits)
    const ss = new Set(cfg.destSections)
    for (const w of dest) if ((!us.size || us.has(w.unit)) && (!ss.size || ss.has(w.section))) pool.push(destToTestWord(w))
  }
  if (cfg.onlyKeys) {
    const ks = new Set(cfg.onlyKeys)
    return pool.filter((w) => ks.has(w.key))
  }
  return pool
}

// ---------- Savollar ----------

export function shuffle<T>(a: T[]): T[] {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[r[i], r[j]] = [r[j], r[i]]
  }
  return r
}

export type GapMap = Map<string, { text: string; answer: string }>

function canDo(t: QuestionType, w: TestWord, gaps: GapMap): boolean {
  switch (t) {
    case 'w2d':
    case 'd2w':
    case 'typeDef':
      return !!w.definition.trim()
    case 'w2t':
    case 't2w':
      return !!w.translation.trim()
    case 'match':
      return !!(w.definition.trim() || w.translation.trim())
    case 'gap':
      return gaps.has(w.key)
  }
}

/** Distraktorlar: avval shu lesson/unit-sarlavhadan, yetmasa — butun to'plamdan */
function distractors(w: TestWord, pool: TestWord[], field: (x: TestWord) => string, n = 3): string[] {
  const right = normWord(field(w))
  const seen = new Set([right])
  const out: string[] = []
  const unitPrefix = w.group.split(':')[0]
  const tiers = [
    pool.filter((x) => x.group === w.group),
    pool.filter((x) => x.group.split(':')[0] === unitPrefix),
    pool,
  ]
  for (const tier of tiers) {
    for (const x of shuffle(tier)) {
      const v = field(x).trim()
      const k = normWord(v)
      if (!v || seen.has(k)) continue
      seen.add(k)
      out.push(v)
      if (out.length >= n) return out
    }
  }
  return out
}

function choice(type: Exclude<QuestionType, 'typeDef' | 'match'>, w: TestWord, pool: TestWord[], gaps: GapMap): Question | null {
  const map = {
    w2d: { prompt: w.word, ans: (x: TestWord) => x.definition },
    d2w: { prompt: w.definition, ans: (x: TestWord) => x.word },
    w2t: { prompt: w.word, ans: (x: TestWord) => x.translation },
    t2w: { prompt: w.translation, ans: (x: TestWord) => x.word },
    gap: { prompt: gaps.get(w.key)?.text ?? '', ans: (x: TestWord) => x.word },
  }[type]
  const ds = distractors(w, pool, map.ans)
  if (ds.length < 1) return null
  return { kind: 'choice', type, word: w, prompt: map.prompt, answer: map.ans(w).trim(), options: shuffle([map.ans(w).trim(), ...ds]) }
}

/**
 * Savollar ro'yxatini tuzish.
 * count — savollar soni (0 = hammasi). Moslashtirish savoli 5–8 so'zni birdan ishlatadi.
 */
export function generateQuestions(pool: TestWord[], cfg: TestConfig, gaps: GapMap): Question[] {
  const words = cfg.shuffle ? shuffle(pool) : [...pool]
  const limit = cfg.count > 0 ? cfg.count : Infinity
  const types = cfg.types.length ? cfg.types : (['w2t'] as QuestionType[])
  const qs: Question[] = []
  let i = 0
  let turn = 0
  while (i < words.length && qs.length < limit) {
    // Turlarni navbat bilan, so'zga mos keladiganini tanlaymiz
    const order = cfg.shuffle ? shuffle(types) : [...types.slice(turn % types.length), ...types.slice(0, turn % types.length)]
    turn++
    const w = words[i]
    let made: Question | null = null
    for (const t of order) {
      if (t === 'match') {
        const rest = words.slice(i).filter((x) => canDo('match', x, gaps))
        if (rest.length < 4) continue
        const n = Math.min(8, Math.max(5, Math.min(rest.length, 6)))
        const group = rest.slice(0, n)
        const useDef = group.every((x) => x.definition.trim())
        const m: MatchQuestion = {
          kind: 'match',
          type: 'match',
          rightLabel: useDef ? 'Definition' : 'Tarjima',
          pairs: group.map((x) => ({ word: x, left: x.word, right: (useDef ? x.definition : x.translation).trim() })),
        }
        // ishlatilgan so'zlarni oldinga suramiz
        const used = new Set(group.map((x) => x.key))
        const others = words.slice(i).filter((x) => !used.has(x.key))
        words.splice(i, words.length - i, ...group, ...others)
        i += group.length
        made = m
        break
      }
      if (!canDo(t, w, gaps)) continue
      if (t === 'typeDef') {
        made = { kind: 'type', type: 'typeDef', word: w, prompt: w.definition, answer: w.word.trim() }
        break
      }
      made = choice(t, w, words, gaps)
      if (made) break
    }
    if (made) {
      qs.push(made)
      if (made.kind !== 'match') i++
    } else i++ // bu so'zga mos tur yo'q — o'tkazamiz
  }
  return qs
}

/** Yozma javobni tekshirish: katta-kichik harf va ortiqcha probellar hisobga olinmaydi */
export function checkTyped(given: string, answer: string) {
  return normWord(given) === normWord(answer)
}

export function questionWords(q: Question): TestWord[] {
  return q.kind === 'match' ? q.pairs.map((p) => p.word) : [q.word]
}

// ---------- AI: bo'sh joy uchun gaplar (saqlanadi) ----------

const sentSchema = Schema.object({
  properties: {
    items: Schema.array({
      items: Schema.object({ properties: { i: Schema.integer(), sentence: Schema.string() } }),
    }),
  },
})

const sentId = (word: string) => encodeURIComponent(normWord(word)).replace(/\./g, '%2E').slice(0, 300) || '_'

/**
 * Definitions so'zlari uchun gap tuzadi (Destination'da kitobdagi misol gap ishlatiladi).
 * Gaplar users/me/testSentences da saqlanadi — keyingi safar AI'ga so'rov ketmaydi.
 */
export async function ensureGapSentences(words: TestWord[], onProgress?: (d: number, t: number) => void): Promise<GapMap> {
  const map: GapMap = new Map()
  for (const w of words.filter((x) => x.source === 'dest' && x.example)) {
    const b = blankOut(w.word, w.example)
    if (b) map.set(w.key, b)
  }
  const defs = words.filter((w) => w.source === 'def')
  if (!defs.length) return map

  // Saqlanganlarini o'qish (where in — 30 tadan)
  const ids = [...new Set(defs.map((w) => sentId(w.word)))]
  const stored = new Map<string, string>()
  for (let i = 0; i < ids.length; i += 30) {
    const snap = await getDocs(query(userCol('testSentences'), where(documentId(), 'in', ids.slice(i, i + 30))))
    snap.forEach((d) => stored.set(d.id, d.data().sentence))
  }

  const missing = defs.filter((w) => !stored.has(sentId(w.word)))
  const uniqMissing = [...new Map(missing.map((w) => [sentId(w.word), w])).values()]
  for (let k = 0; k < uniqMissing.length; k += 25) {
    const part = uniqMissing.slice(k, k + 25)
    const res = await generateJson<{ items: Array<{ i: number; sentence: string }> }>({
      schema: sentSchema,
      tier: 'fast',
      temperature: 0.6,
      system:
        "Sen ingliz tili o'qituvchisisan. Har so'z uchun B1 darajadagi bitta tabiiy inglizcha gap yoz. So'z gapda aynan berilgan shaklda yoki oddiy grammatik shaklda (ko'plik, o'tgan zamon) qatnashsin. Gap 8-16 so'zdan iborat bo'lsin va ma'noni ochib bersin.",
      prompt: JSON.stringify(part.map((w, i) => ({ i, word: w.word, meaning: w.definition || w.translation }))),
    })
    const b = writeBatch(firestore())
    for (const it of res.items ?? []) {
      const w = part[it.i]
      if (!w || !it.sentence || !blankOut(w.word, it.sentence)) continue
      stored.set(sentId(w.word), it.sentence)
      b.set(userDoc('testSentences', sentId(w.word)), { word: w.word, sentence: it.sentence, createdAt: serverTimestamp() })
    }
    await b.commit()
    onProgress?.(Math.min(k + 25, uniqMissing.length), uniqMissing.length)
  }

  for (const w of defs) {
    const s = stored.get(sentId(w.word))
    const b = s && blankOut(w.word, s)
    if (b) map.set(w.key, b)
  }
  return map
}

// ---------- Natijalar ----------

export const useTestResults = createCollectionStore<TestResultDoc>('testResults', (id, d) => ({
  id,
  createdAt: d.createdAt?.toMillis?.() ?? d.clientTime ?? Date.now(),
  durationMs: d.durationMs ?? 0,
  total: d.total ?? 0,
  correct: d.correct ?? 0,
  percent: d.percent ?? 0,
  sourceLabel: d.sourceLabel ?? '',
  types: d.types ?? [],
  mistakes: d.mistakes ?? [],
  words: d.words ?? [],
}))

export async function saveTestResult(r: Omit<TestResultDoc, 'id' | 'createdAt'>) {
  await addDoc(userCol('testResults'), { ...r, createdAt: serverTimestamp(), clientTime: Date.now() })
}

export async function deleteTestResult(id: string) {
  await deleteDoc(userDoc('testResults', id))
}

/** Eng ko'p xato qilingan so'zlar (butun tarix bo'yicha) */
export function mostMissed(results: TestResultDoc[], limit = 20) {
  const m = new Map<string, { key: string; word: string; translation: string; count: number; last: number }>()
  for (const r of results)
    for (const x of r.mistakes) {
      const cur = m.get(x.key) ?? { ...x, count: 0, last: 0 }
      cur.count++
      cur.last = Math.max(cur.last, r.createdAt)
      m.set(x.key, cur)
    }
  return [...m.values()].sort((a, b) => b.count - a.count || b.last - a.last).slice(0, limit)
}

export function scoreSummary(questions: Question[], answers: Answer[]) {
  const correct = answers.reduce((s, a) => s + (a?.score ?? 0), 0)
  return { correct: Math.round(correct * 10) / 10, total: questions.length, percent: questions.length ? Math.round((correct / questions.length) * 100) : 0 }
}
