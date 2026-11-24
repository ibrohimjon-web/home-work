import { Schema } from 'firebase/ai'
import { generateJson } from './ai'
import type { DefinitionInput } from '@/types'

const schema = Schema.object({
  properties: {
    items: Schema.array({
      items: Schema.object({
        properties: {
          i: Schema.integer(),
          wordTranslation: Schema.string(),
          definition: Schema.string(),
          definitionTranslation: Schema.string(),
        },
      }),
    }),
  },
})

const SYSTEM = `Sen ingliz tili o'qituvchisisan. O'zbek tilida (lotin yozuvida) aniq, qisqa tarjima qilasan.
- wordTranslation: so'zning o'zbekcha tarjimasi (1-4 so'z, bir nechta ma'no bo'lsa vergul bilan).
- definition: agar berilmagan bo'lsa, B1-B2 darajadagi qisqa inglizcha ta'rif (learner's dictionary uslubida).
- definitionTranslation: inglizcha ta'rifning o'zbekcha tarjimasi.
Faqat so'ralgan qatorlar uchun javob ber, "i" maydonini o'zgartirma.`

/**
 * Bo'sh qolgan tarjimalarni (va kerak bo'lsa definitionni) AI bilan to'ldiradi.
 * Faqat bo'sh maydonlar to'ldiriladi — foydalanuvchi yozganlari o'zgarmaydi.
 * Qaytaradi: to'ldirilgan qatorlar va qaysi kataklar AI tomonidan yozilgani.
 */
export async function fillTranslations(
  rows: DefinitionInput[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ rows: DefinitionInput[]; filled: Set<string> }> {
  const out = rows.map((r) => ({ ...r }))
  const filled = new Set<string>()
  const need = rows
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => r.word.trim() && (!r.wordTranslation.trim() || !r.definitionTranslation.trim() || !r.definition.trim()))

  const CHUNK = 30
  for (let k = 0; k < need.length; k += CHUNK) {
    const part = need.slice(k, k + CHUNK)
    const payload = part.map(({ r, i }) => ({ i, word: r.word, definition: r.definition || null }))
    const res = await generateJson<{ items: Array<{ i: number } & Partial<DefinitionInput>> }>({
      schema,
      system: SYSTEM,
      prompt: `Quyidagi so'zlar uchun tarjimalarni JSON ko'rinishida qaytar:\n${JSON.stringify(payload, null, 1)}`,
      temperature: 0.2,
      tier: 'fast',
    })
    for (const it of res.items ?? []) {
      const row = out[it.i]
      if (!row) continue
      for (const f of ['wordTranslation', 'definition', 'definitionTranslation'] as const) {
        const v = it[f]?.trim()
        if (!row[f].trim() && v) {
          row[f] = v
          filled.add(`${it.i}:${f}`)
        }
      }
    }
    onProgress?.(Math.min(k + CHUNK, need.length), need.length)
  }
  return { rows: out, filled }
}
