import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, RotateCcw, Shuffle } from 'lucide-react'
import { SpeakButton } from './ui/SpeakButton'

export interface FlashcardItem {
  id: string
  front: ReactNode
  back: ReactNode
  speak?: string
}

/** Kartochka rejimi: old tomon → bosilsa orqa tomon. ← → bilan almashtirish, Probel — aylantirish. */
export function Flashcards({ items }: { items: FlashcardItem[] }) {
  const [order, setOrder] = useState<number[]>(() => items.map((_, i) => i))
  const [pos, setPos] = useState(0)
  const [flipped, setFlipped] = useState(false)

  useEffect(() => {
    setOrder(items.map((_, i) => i))
    setPos(0)
    setFlipped(false)
  }, [items])

  const go = useCallback(
    (d: number) => {
      setFlipped(false)
      setPos((p) => Math.min(Math.max(p + d, 0), order.length - 1))
    },
    [order.length],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select')) return
      if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === ' ') {
        e.preventDefault()
        setFlipped((f) => !f)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go])

  const item = useMemo(() => items[order[pos]], [items, order, pos])
  if (!items.length) return <p className="py-10 text-center text-sm text-slate-500">Kartochka uchun so'z yo'q.</p>

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>
          {pos + 1} / {items.length}
        </span>
        <div className="flex gap-1">
          <button
            className="btn-ghost !px-2.5 !py-1.5"
            onClick={() => {
              setOrder((o) => [...o].sort(() => Math.random() - 0.5))
              setPos(0)
              setFlipped(false)
            }}
          >
            <Shuffle size={16} /> Aralashtirish
          </button>
          <button
            className="btn-ghost !px-2.5 !py-1.5"
            onClick={() => {
              setOrder(items.map((_, i) => i))
              setPos(0)
              setFlipped(false)
            }}
          >
            <RotateCcw size={16} />
          </button>
        </div>
      </div>

      <div className="[perspective:1200px]">
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className={`relative block h-72 w-full transition-transform duration-500 [transform-style:preserve-3d] ${flipped ? '[transform:rotateY(180deg)]' : ''}`}
          aria-label="Kartochkani aylantirish"
        >
          <div className="card absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 [backface-visibility:hidden]">
            {item?.front}
            {item?.speak && <SpeakButton text={item.speak} size={22} />}
            <span className="absolute bottom-3 text-xs text-slate-400">Bosing yoki Probel — aylantirish</span>
          </div>
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-y-auto rounded-2xl border border-brand-200 bg-brand-50 p-6 shadow-sm [backface-visibility:hidden] [transform:rotateY(180deg)] dark:border-brand-800 dark:bg-slate-800">
            {item?.back}
          </div>
        </button>
      </div>

      <div className="flex justify-center gap-3">
        <button className="btn-outline" onClick={() => go(-1)} disabled={pos === 0}>
          <ChevronLeft size={18} /> Oldingi
        </button>
        <button className="btn-primary" onClick={() => go(1)} disabled={pos >= items.length - 1}>
          Keyingi <ChevronRight size={18} />
        </button>
      </div>
    </div>
  )
}
