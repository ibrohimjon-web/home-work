import { useMemo } from 'react'
import { useDefinitions } from '@/services/definitions'
import { useDestinationUnits, useDestinationWords } from '@/services/destination'

/**
 * "Mening so'zlarim" — AI misollarida ishlatish uchun.
 * Tartib: shu lessonning Definitions so'zlari → shu lessonga biriktirilgan Destination unitlari → qolgan Definitions → Destination mavzu so'zlari.
 */
export function useMyWords(lesson?: number | null, limit = 150) {
  const { items: defs } = useDefinitions()
  const { items: dest } = useDestinationWords()
  const { items: units } = useDestinationUnits()
  return useMemo(() => {
    const linked = new Set(units.filter((u) => lesson && u.lessons.includes(lesson)).map((u) => u.unit))
    const ws = [
      ...defs.filter((d) => d.lesson === lesson).map((d) => d.word),
      ...dest.filter((w) => linked.has(w.unit)).map((w) => w.word),
      ...defs.map((d) => d.word),
      ...dest.filter((w) => w.section === 'Topic vocabulary').map((w) => w.word),
    ]
    return [...new Set(ws.map((w) => w.trim()).filter(Boolean))].slice(0, limit)
  }, [defs, dest, units, lesson, limit])
}
