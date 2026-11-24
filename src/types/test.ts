/** Test uchun umumiy so'z (Definitions yoki Destination'dan) */
export interface TestWord {
  key: string // "d:<id>" — Definitions, "x:<id>" — Destination
  source: 'def' | 'dest'
  word: string
  translation: string
  definition: string
  example: string
  /** Distraktorlar shu guruhdan olinadi: "L3" (lesson) yoki "U12:Phrasal verbs" */
  group: string
  label: string // "Lesson 3" / "Destination U12"
}

export type QuestionType = 'w2d' | 'd2w' | 'w2t' | 't2w' | 'typeDef' | 'match' | 'gap'

export const QUESTION_TYPES: Array<{ id: QuestionType; label: string; hint: string }> = [
  { id: 'w2d', label: "So'z → definition", hint: '4 variant' },
  { id: 'd2w', label: "Definition → so'z", hint: '4 variant' },
  { id: 'w2t', label: "So'z → tarjima", hint: '4 variant' },
  { id: 't2w', label: "Tarjima → so'z", hint: '4 variant' },
  { id: 'typeDef', label: "Definition → so'zni yozish", hint: 'imlo tekshiriladi' },
  { id: 'match', label: 'Moslashtirish', hint: "5–8 juft" },
  { id: 'gap', label: "Bo'sh joyni to'ldirish", hint: 'gap ichida ___' },
]

export interface ChoiceQuestion {
  kind: 'choice'
  type: Exclude<QuestionType, 'typeDef' | 'match'>
  word: TestWord
  prompt: string
  options: string[]
  answer: string
}

export interface TypeQuestion {
  kind: 'type'
  type: 'typeDef'
  word: TestWord
  prompt: string
  answer: string
}

export interface MatchQuestion {
  kind: 'match'
  type: 'match'
  pairs: Array<{ word: TestWord; left: string; right: string }>
  rightLabel: string
}

export type Question = ChoiceQuestion | TypeQuestion | MatchQuestion

export interface Answer {
  /** 0..1 (moslashtirishda qisman ball) */
  score: number
  given: string | Record<string, string>
  wrongKeys: string[]
}

export interface TestConfig {
  sourceMode: 'all' | 'one' | 'many'
  lessons: number[]
  includeDestination: boolean
  destUnits: number[]
  destSections: string[]
  onlyDestination?: boolean
  count: number // 0 — hammasi
  shuffle: boolean
  types: QuestionType[]
  feedback: 'each' | 'end'
  /** "Xatolarni qayta ishlash" uchun — faqat shu so'zlar */
  onlyKeys?: string[]
}

export interface TestResultDoc {
  id: string
  createdAt: number
  durationMs: number
  total: number
  correct: number
  percent: number
  sourceLabel: string
  types: QuestionType[]
  mistakes: Array<{ key: string; word: string; translation: string }>
  words: string[]
}
