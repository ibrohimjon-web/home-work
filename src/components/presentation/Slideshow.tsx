import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, MessageSquareText, X } from 'lucide-react'
import type { Slide } from '@/services/presentations'
import { Highlighted, SlideView } from './SlideView'

/** To'liq ekran slayd-shou: ← → (yoki bosish/surish) bilan almashtirish, N — so'zlash matni, Esc — chiqish */
export function Slideshow({ slides, start = 0, onClose }: { slides: Slide[]; start?: number; onClose: () => void }) {
  const [i, setI] = useState(start)
  const [notes, setNotes] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const touchX = useRef<number | null>(null)

  const go = useCallback((d: number) => setI((x) => Math.min(Math.max(x + d, 0), slides.length - 1)), [slides.length])

  useEffect(() => {
    void box.current?.requestFullscreen?.().catch(() => {})
    const onFs = () => {
      if (!document.fullscreenElement) onClose()
    }
    document.addEventListener('fullscreenchange', onFs)
    return () => {
      document.removeEventListener('fullscreenchange', onFs)
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    }
  }, [onClose])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault()
        go(1)
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault()
        go(-1)
      } else if (e.key === 'Escape') onClose()
      else if (e.key.toLowerCase() === 'n') setNotes((v) => !v)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, onClose])

  const s = slides[i]
  return (
    <div
      ref={box}
      className="fixed inset-0 z-[70] flex flex-col bg-slate-950 text-white"
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null) return
        const dx = e.changedTouches[0].clientX - touchX.current
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1)
        touchX.current = null
      }}
    >
      <div className="flex min-h-0 flex-1 items-center justify-center p-4 sm:p-8" onClick={() => go(1)}>
        <div className="w-full max-w-[min(100%,calc((100dvh-8rem)*16/9))]">
          <SlideView slide={s} index={i} total={slides.length} big />
        </div>
      </div>
      {notes && (
        <div className="max-h-[30vh] overflow-y-auto border-t border-white/10 bg-slate-900 px-6 py-4 text-lg leading-relaxed">
          <Highlighted text={s.notes || '—'} />
        </div>
      )}
      <div className="flex items-center justify-center gap-3 bg-slate-900/80 px-4 py-2 text-sm">
        <button className="rounded-lg p-2 hover:bg-white/10 disabled:opacity-30" onClick={() => go(-1)} disabled={i === 0} aria-label="Oldingi">
          <ChevronLeft size={22} />
        </button>
        <span className="tabular-nums">
          {i + 1} / {slides.length}
        </span>
        <button className="rounded-lg p-2 hover:bg-white/10 disabled:opacity-30" onClick={() => go(1)} disabled={i === slides.length - 1} aria-label="Keyingi">
          <ChevronRight size={22} />
        </button>
        <button className={`ml-4 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 ${notes ? 'bg-brand-600' : 'hover:bg-white/10'}`} onClick={() => setNotes((v) => !v)} title="N">
          <MessageSquareText size={16} /> Nutq matni
        </button>
        <button className="rounded-lg p-2 hover:bg-white/10" onClick={onClose} aria-label="Chiqish (Esc)">
          <X size={20} />
        </button>
      </div>
    </div>
  )
}
