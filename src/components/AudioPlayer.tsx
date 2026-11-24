import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { Pause, Play, Repeat, RotateCcw, RotateCw, X } from 'lucide-react'
import { fmtTime } from '@/services/listening'

export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2]
const REPEATS = [1, 2, 3, 5, 10, 0] // 0 — cheksiz

export interface AudioPlayerHandle {
  seek: (t: number, play?: boolean) => void
  toggle: () => void
}

/**
 * Pleyer: play/pauza, ±5 s, progress bo'ylab surish, tezlik, butun audioni N marta takrorlash, A–B oralig'i.
 * Klaviatura: Probel — pauza, ← → — 5 soniya.
 */
export const AudioPlayer = forwardRef<
  AudioPlayerHandle,
  {
    src: string
    initialTime?: number
    onTime?: (t: number) => void
    onPersist?: (t: number, duration: number) => void
  }
>(function AudioPlayer({ src, initialTime = 0, onTime, onPersist }, ref) {
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(initialTime)
  const [duration, setDuration] = useState(0)
  const [speed, setSpeed] = useState(() => {
    try {
      return Number(localStorage.getItem('audio-speed')) || 1
    } catch {
      return 1
    }
  })
  const [repeat, setRepeat] = useState(1)
  const playsLeft = useRef(0)
  const [a, setA] = useState<number | null>(null)
  const [b, setB] = useState<number | null>(null)
  const persistRef = useRef(onPersist)
  persistRef.current = onPersist

  const el = () => audio.current!

  const seek = useCallback((t: number, play?: boolean) => {
    const x = el()
    x.currentTime = Math.min(Math.max(0, t), x.duration || t)
    setTime(x.currentTime)
    if (play) void x.play()
  }, [])
  const toggle = useCallback(() => {
    const x = el()
    if (x.paused) void x.play()
    else x.pause()
  }, [])
  useImperativeHandle(ref, () => ({ seek, toggle }), [seek, toggle])

  useEffect(() => {
    el().playbackRate = speed
    try {
      localStorage.setItem('audio-speed', String(speed))
    } catch {
      /* ignore */
    }
  }, [speed])

  // Klaviatura
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t?.closest('input, textarea, select, [contenteditable]')) return
      if (e.code === 'Space') {
        e.preventDefault()
        toggle()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        seek(el().currentTime - 5)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        seek(el().currentTime + 5)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [seek, toggle])

  // Joyni saqlash: har 5 soniyada (o'ynayotganda), pauzada va sahifadan chiqqanda
  useEffect(() => {
    const iv = setInterval(() => {
      const x = audio.current
      if (x && !x.paused) persistRef.current?.(x.currentTime, x.duration || 0)
    }, 5000)
    return () => {
      clearInterval(iv)
      const x = audio.current
      if (x) persistRef.current?.(x.currentTime, x.duration || 0)
    }
  }, [])

  function onTimeUpdate() {
    const x = el()
    // A–B oralig'i
    if (a !== null && b !== null && b > a && x.currentTime >= b) {
      x.currentTime = a
    }
    setTime(x.currentTime)
    onTime?.(x.currentTime)
  }

  function onEnded() {
    if (a !== null && b !== null) return
    if (repeat === 0 || playsLeft.current > 1) {
      if (repeat !== 0) playsLeft.current--
      el().currentTime = 0
      void el().play()
    } else {
      setPlaying(false)
      playsLeft.current = repeat
    }
  }

  const abActive = a !== null && b !== null && b > a
  const pct = duration ? (time / duration) * 100 : 0

  return (
    <div className="card space-y-4 p-4 sm:p-5">
      <audio
        ref={audio}
        src={src}
        preload="auto"
        onLoadedMetadata={() => {
          const x = el()
          setDuration(x.duration)
          x.playbackRate = speed
          if (initialTime > 1 && initialTime < x.duration - 1) x.currentTime = initialTime
        }}
        onTimeUpdate={onTimeUpdate}
        onPlay={() => setPlaying(true)}
        onPause={() => {
          setPlaying(false)
          persistRef.current?.(el().currentTime, el().duration || 0)
        }}
        onEnded={onEnded}
      />

      {/* Progress */}
      <div className="space-y-1">
        <div className="relative h-6">
          {abActive && duration > 0 && (
            <div
              className="pointer-events-none absolute top-2 h-2 rounded bg-amber-400/40"
              style={{ left: `${(a! / duration) * 100}%`, width: `${((b! - a!) / duration) * 100}%` }}
            />
          )}
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={time}
            onChange={(e) => seek(Number(e.target.value))}
            className="absolute inset-0 w-full cursor-pointer accent-brand-600"
            aria-label="Audio joyi"
            style={{ background: `linear-gradient(to right, transparent ${pct}%, transparent ${pct}%)` }}
          />
        </div>
        <div className="flex justify-between text-xs tabular-nums text-slate-500">
          <span>{fmtTime(time)}</span>
          <span>{fmtTime(duration)}</span>
        </div>
      </div>

      {/* Asosiy tugmalar */}
      <div className="flex items-center justify-center gap-3">
        <button className="btn-ghost flex-col !gap-0 !px-3 text-xs" onClick={() => seek(time - 5)} title="5 soniya orqaga (←)">
          <RotateCcw size={22} />5s
        </button>
        <button
          className="grid size-16 place-items-center rounded-full bg-brand-600 text-white shadow-lg shadow-brand-600/30 transition hover:bg-brand-700 active:scale-95"
          onClick={toggle}
          aria-label={playing ? 'Pauza' : "O'ynatish"}
          title="Probel"
        >
          {playing ? <Pause size={28} /> : <Play size={28} className="ml-1" />}
        </button>
        <button className="btn-ghost flex-col !gap-0 !px-3 text-xs" onClick={() => seek(time + 5)} title="5 soniya oldinga (→)">
          <RotateCw size={22} />5s
        </button>
      </div>

      {/* Tezlik, takrorlash, A–B */}
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 border-t border-slate-100 pt-4 text-sm dark:border-slate-800">
        <div className="flex items-center gap-1">
          <span className="mr-1 text-xs text-slate-500">Tezlik</span>
          {SPEEDS.map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              className={`rounded-lg px-2 py-1 text-xs font-medium tabular-nums ${speed === s ? 'bg-brand-600 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}
            >
              {s}x
            </button>
          ))}
        </div>

        <label className="flex items-center gap-1.5">
          <Repeat size={16} className="text-slate-500" />
          <select
            className="input !w-auto !py-1 text-xs"
            value={repeat}
            onChange={(e) => {
              const n = Number(e.target.value)
              setRepeat(n)
              playsLeft.current = n
            }}
            aria-label="Takrorlash soni"
          >
            {REPEATS.map((n) => (
              <option key={n} value={n}>
                {n === 1 ? 'Takrorlashsiz' : n === 0 ? 'Cheksiz' : `${n} marta`}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center gap-1">
          <button className={`btn !px-2.5 !py-1 text-xs ${a !== null ? 'bg-amber-500 text-white' : 'btn-outline'}`} onClick={() => setA(time)} title="A nuqta — hozirgi joy">
            A{a !== null && ` ${fmtTime(a)}`}
          </button>
          <button
            className={`btn !px-2.5 !py-1 text-xs ${b !== null ? 'bg-amber-500 text-white' : 'btn-outline'}`}
            onClick={() => {
              if (a !== null && time > a) {
                setB(time)
                seek(a, true)
              }
            }}
            disabled={a === null}
            title="B nuqta — shu oraliq takrorlanadi"
          >
            B{b !== null && ` ${fmtTime(b)}`}
          </button>
          {(a !== null || b !== null) && (
            <button
              className="btn-ghost !p-1"
              onClick={() => {
                setA(null)
                setB(null)
              }}
              title="A–B ni o'chirish"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>
      {abActive && <p className="text-center text-xs text-amber-600">A–B oralig'i takrorlanmoqda: {fmtTime(a!)} → {fmtTime(b!)}</p>}
    </div>
  )
})
