/**
 * Bajariladigan mashqlar — Destination, Reading va Murphy uchun umumiy format.
 *  gap       — prompt'da "___" bor, javob yoziladi (wordBank bo'lsa — so'zlar ro'yxati ko'rsatiladi)
 *  choice    — options dan bittasini tanlash
 *  truefalse — answer: "true" | "false"
 *  match     — prompt (chap) ↔ answer (o'ng) juftlash
 *  short     — qisqa javob (AI baholaydi yoki namunaviy javob ko'rsatiladi)
 *  correct   — gapdagi xatoni tuzatish (to'g'rilangan gap yoziladi)
 */
export type ExerciseKind = 'gap' | 'choice' | 'truefalse' | 'match' | 'short' | 'correct'

export interface ExerciseItem {
  prompt: string
  options?: string[]
  answer: string
  /** Qabul qilinadigan boshqa javoblar */
  alternatives?: string[]
  explanation?: string
}

export interface Exercise {
  kind: ExerciseKind
  title?: string
  instruction: string
  wordBank?: string[]
  items: ExerciseItem[]
  /** Javoblar AI tomonidan tuzilgan (kitob kalitidan emas) */
  aiAnswers?: boolean
  /** Qayerdan: kitob sahifasidan yoki AI tuzgan */
  origin?: 'page' | 'ai'
}

export interface ExerciseSet {
  exercises: Exercise[]
  createdAt: number
  model?: string
}
