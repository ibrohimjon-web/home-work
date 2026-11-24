import { Schema } from 'firebase/ai'
import { generateJson, type AiTier } from './ai'
import type { Exercise, ExerciseSet } from '@/types/exercise'

/** Mashqlar uchun umumiy JSON sxema (structured output) */
export const exerciseSchema = Schema.object({
  properties: {
    exercises: Schema.array({
      items: Schema.object({
        properties: {
          kind: Schema.enumString({ enum: ['gap', 'choice', 'truefalse', 'match', 'short', 'correct'] }),
          title: Schema.string(),
          instruction: Schema.string(),
          wordBank: Schema.array({ items: Schema.string() }),
          items: Schema.array({
            items: Schema.object({
              properties: {
                prompt: Schema.string(),
                options: Schema.array({ items: Schema.string() }),
                answer: Schema.string(),
                alternatives: Schema.array({ items: Schema.string() }),
                explanation: Schema.string(),
              },
              optionalProperties: ['options', 'alternatives', 'explanation'],
            }),
          }),
        },
        optionalProperties: ['title', 'wordBank'],
      }),
    }),
  },
})

export const EXERCISE_RULES = `Mashq qoidalari:
- kind="gap": prompt ichida "_____" bo'sh joy(lar); answer — o'sha joyga yoziladigan so'z/ibora. Bir nechta bo'sh joy bo'lsa answer qismlari "|" bilan ajratiladi ("is working|isn't"). alternatives — boshqa to'g'ri variantlar (masalan qisqartmali shakl: "isn't" / "is not"). Kerak bo'lsa wordBank ber.
- kind="choice": HAR BIR item'da albatta 4 ta options bo'lsin (1 to'g'ri + 3 chalg'ituvchi), answer — options dan biri (aynan bir xil matn).
- kind="truefalse": answer faqat "True" yoki "False".
- kind="match": har item'da prompt (chap tomon) va answer (o'ng tomon) — juftliklar; 5-8 ta.
- kind="correct": prompt — bitta xatosi bor gap, answer — to'g'rilangan to'liq gap.
- kind="short": prompt — savol, answer — qisqa namunaviy javob.
- explanation: o'zbekcha 1 qisqa izoh (nega shunday).
- instruction: o'zbekcha, qisqa. Gaplar inglizcha, B1 darajada, tabiiy.`

/** AI javobini tozalash (saqlangan mashqlarni o'qishda ham ishlatiladi) */
export function normalizeExercises(set: { exercises: Exercise[] }): Exercise[] {
  return (set.exercises ?? [])
    .map((e) => ({
      ...e,
      items: (e.items ?? []).filter((i) => i.prompt?.trim() && i.answer?.trim()),
      wordBank: e.wordBank?.filter(Boolean),
    }))
    .filter((e) => e.items.length > 0)
    .map((e) => (e.kind === 'choice' ? { ...e, items: fixChoiceOptions(e.items) } : e))
}

/**
 * "Variant tanlash" savollarida: javob variantlar ichida bo'lsin, kamida 3 ta variant bo'lsin.
 * AI variant bermagan bo'lsa — shu mashqdagi boshqa savollarning javoblaridan to'ldiriladi.
 */
function fixChoiceOptions(items: Exercise['items']): Exercise['items'] {
  const pool = [...new Set(items.map((i) => i.answer.trim()))]
  return items.map((it, k) => {
    const opts = [...new Set((it.options ?? []).map((o) => o.trim()).filter(Boolean))]
    if (!opts.some((o) => o.toLowerCase() === it.answer.trim().toLowerCase())) opts.push(it.answer.trim())
    const extra = pool.filter((p) => !opts.some((o) => o.toLowerCase() === p.toLowerCase()))
    // deterministik aralashtirish: savol raqamiga qarab
    for (let j = 0; opts.length < 4 && j < extra.length; j++) opts.push(extra[(j + k) % extra.length])
    const uniq = [...new Set(opts)]
    // to'g'ri javob doim birinchi turmasin
    const shift = k % uniq.length
    return { ...it, options: [...uniq.slice(shift), ...uniq.slice(0, shift)] }
  })
}

export async function generateExercises(opts: { prompt: string; tier?: AiTier }): Promise<ExerciseSet> {
  const res = await generateJson<{ exercises: Exercise[] }>({
    schema: exerciseSchema,
    system: `Sen tajribali ingliz tili o'qituvchisisan. O'quvchi uchun interaktiv mashqlar tuzasan.\n${EXERCISE_RULES}`,
    prompt: opts.prompt,
    temperature: 0.7,
    tier: opts.tier ?? 'fast',
  })
  const exercises = normalizeExercises(res).map((e) => ({ ...e, aiAnswers: true, origin: 'ai' as const }))
  if (!exercises.length) throw new Error("AI mashq tuza olmadi. \"Qayta yaratish\" ni bosing.")
  return { exercises, createdAt: Date.now() }
}

/**
 * Bir nechta mashqni parallel, alohida kichik so'rovlar bilan tuzish — tezroq va ishonchliroq.
 * Har bir task bitta mashq turini tasvirlaydi; natijalar tartib bilan birlashtiriladi.
 */
export async function generateExercisesParallel(opts: { context: string; tasks: string[]; tier?: AiTier }): Promise<ExerciseSet> {
  const one = (task: string, temperature: number) =>
    generateJson<{ exercises: Exercise[] }>({
      schema: exerciseSchema,
      system: `Sen tajribali ingliz tili o'qituvchisisan. O'quvchi uchun interaktiv mashq tuzasan.\n${EXERCISE_RULES}`,
      prompt: `Faqat BITTA mashq tuz: ${task}\n\n${opts.context}`,
      temperature,
      tier: opts.tier ?? 'fast',
      maxOutputTokens: 2500,
      timeoutMs: 60_000,
    }).then((r) => {
      if (!normalizeExercises(r).length) throw new Error("Bo'sh mashq")
      return r
    })
  // Bir vaqtda ko'pi bilan 2 ta so'rov (bepul rejaning daqiqalik limiti uchun).
  // Model ba'zan "aylanib qoladi" (JSON chala) — bir marta pastroq temperatura bilan qayta so'raymiz.
  const results: PromiseSettledResult<{ exercises: Exercise[] }>[] = new Array(opts.tasks.length)
  let next = 0
  const worker = async () => {
    while (next < opts.tasks.length) {
      const i = next++
      const task = opts.tasks[i]
      results[i] = await one(task, 0.6)
        .catch(() => one(task, 0.2))
        .then(
          (value) => ({ status: 'fulfilled', value }) as const,
          (reason) => ({ status: 'rejected', reason }) as const,
        )
    }
  }
  await Promise.all([worker(), worker()])
  const exercises = results.flatMap((r) => (r.status === 'fulfilled' ? normalizeExercises(r.value).slice(0, 1) : [])).map((e) => ({ ...e, aiAnswers: true, origin: 'ai' as const }))
  if (!exercises.length) {
    const err = results.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined
    throw err?.reason instanceof Error ? err.reason : new Error('AI mashq tuza olmadi. "Qayta yaratish" ni bosing.')
  }
  return { exercises, createdAt: Date.now() }
}

export function destinationExercisePrompt(unitTitle: string, words: Array<{ word: string; translation: string; section: string; example: string }>) {
  const bySection = new Map<string, typeof words>()
  for (const w of words) {
    if (!bySection.has(w.section)) bySection.set(w.section, [])
    bySection.get(w.section)!.push(w)
  }
  const list = [...bySection.entries()]
    .map(([s, ws]) => `## ${s}\n` + ws.map((w) => `- ${w.word} — ${w.translation}`).join('\n'))
    .join('\n\n')
  return `Destination B1 kitobi, "${unitTitle}" uniti. Faqat quyidagi so'zlardan foydalanib 5 ta mashq tuz:
1) gap — Topic vocabulary so'zlari bilan 8 ta gap, wordBank bilan (wordBank'da 2 ta ortiqcha so'z bo'lsin).
2) choice — Phrasal verbs va Prepositional phrases bo'yicha 6 ta savol.
3) gap — Word formation: 6 ta gap, prompt oxirida qavs ichida asos so'z bo'lsin, masalan "She is very _____. (CREATE)".
4) match — 8 ta inglizcha so'z ↔ o'zbekcha tarjima.
5) correct — Word patterns (predloglar) bo'yicha 5 ta xato gap.
Misol gaplarni kitobdagidan ko'chirma, yangi gaplar tuz.

So'zlar:
${list}`
}
