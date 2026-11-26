import { useCallback, useEffect, useRef, useState } from 'react'
import { FastForward, Maximize, Minimize, Pause, Play, RotateCcw, RotateCw } from 'lucide-react'
import { fmtTime } from '@/services/listening'

/* YouTube IFrame Player API — minimal turlar */
interface YTPlayer {
  playVideo(): void
  pauseVideo(): void
  seekTo(s: number, allow: boolean): void
  getCurrentTime(): number
  getDuration(): number
  getPlayerState(): number
  setPlaybackRate(r: number): void
  getPlaybackRate(): number
  destroy(): void
}
declare global {
  interface Window {
    YT?: { Player: new (el: HTMLElement, opts: unknown) => YTPlayer; PlayerState: Record<string, number> }
    onYouTubeIframeAPIReady?: () => void
  }
}

let apiPromise: Promise<void> | null = null
function loadApi() {
  if (window.YT?.Player) return Promise.resolve()
  if (!apiPromise)
    apiPromise = new Promise((res) => {
      const prev = window.onYouTubeIframeAPIReady
      window.onYouTubeIframeAPIReady = () => {
        prev?.()
        res()
      }
      const s = document.createElement('script')
      s.src = 'https://www.youtube.com/iframe_api'
      document.head.append(s)
    })
  return apiPromise
}

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]

/**
 * YouTube video + o'zimizning boshqaruv: play/pauza, ±5 s (← →), tezlik, bosib turganda 2x, to'liq ekran.
 * onPersist — joyni saqlash (har 5 s, pauzada, chiqishda).
 */
export function YouTubePlayer({
  videoId,
  start = 0,
  onPersist,
}: {
  videoId: string
  start?: number
  onPersist?: (t: number, duration: number) => void
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const player = useRef<YTPlayer | null>(null)
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(start)
  const [duration, setDuration] = useState(0)
  const [rate, setRate] = useState(1)
  const [boost, setBoost] = useState(false)
  const [fs, setFs] = useState(false)
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const held = useRef(false)
  const rateBeforeHold = useRef(1)
  const persist = useRef(onPersist)
  persist.current = onPersist

  useEffect(() => {
    let alive = true
    void loadApi().then(() => {
      if (!alive || !host.current) return
      const el = document.createElement('div')
      host.current.innerHTML = ''
      host.current.append(el)
      player.current = new window.YT!.Player(el, {
        videoId,
        width: '100%',
        height: '100%',
        playerVars: { start: Math.floor(start), controls: 0, rel: 0, modestbranding: 1, playsinline: 1, disablekb: 1, iv_load_policy: 3 },
        events: {
          onReady: () => {
            if (!alive) return
            setReady(true)
            setDuration(player.current!.getDuration())
          },
          onStateChange: (e: { data: number }) => {
            const st = window.YT!.PlayerState
            setPlaying(e.data === st.PLAYING)
            if (e.data === st.PAUSED || e.data === st.ENDED) persist.current?.(player.current!.getCurrentTime(), player.current!.getDuration())
            if (e.data === st.PLAYING) setDuration(player.current!.getDuration())
          },
        },
      })
    })
    return () => {
      alive = false
      const p = player.current
      if (p) {
        try {
          persist.current?.(p.getCurrentTime(), p.getDuration())
        } catch {
          /* player hali tayyor emas */
        }
        p.destroy()
      }
      player.current = null
      setReady(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId])

  // Vaqtni yangilab turish + har 5 s saqlash
  useEffect(() => {
    if (!ready) return
    let n = 0
    const iv = setInterval(() => {
      const p = player.current
      if (!p) return
      setTime(p.getCurrentTime())
      if (++n % 20 === 0 && p.getPlayerState() === 1) persist.current?.(p.getCurrentTime(), p.getDuration())
    }, 250)
    return () => clearInterval(iv)
  }, [ready])

  const toggle = useCallback(() => {
    const p = player.current
    if (!p) return
    if (p.getPlayerState() === 1) p.pauseVideo()
    else p.playVideo()
  }, [])
  const seek = useCallback((t: number) => {
    const p = player.current
    if (!p) return
    const x = Math.max(0, Math.min(t, p.getDuration() || t))
    p.seekTo(x, true)
    setTime(x)
  }, [])
  const setSpeed = (r: number) => {
    player.current?.setPlaybackRate(r)
    setRate(r)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable]')) return
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        seek((player.current?.getCurrentTime() ?? 0) - 5)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        seek((player.current?.getCurrentTime() ?? 0) + 5)
      } else if (e.code === 'Space') {
        e.preventDefault()
        toggle()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [seek, toggle])

  // To'liq ekran: brauzer qo'llasa — haqiqiy (Android/kompyuter, telefon gorizontal buriladi),
  // qo'llamasa (iPhone) — butun ekranni egallaydigan qatlam
  const [pseudoFs, setPseudoFs] = useState(false)
  useEffect(() => {
    const on = () => {
      const d = document as Document & { webkitFullscreenElement?: Element }
      setFs((d.fullscreenElement ?? d.webkitFullscreenElement) === wrap.current)
    }
    document.addEventListener('fullscreenchange', on)
    document.addEventListener('webkitfullscreenchange', on)
    return () => {
      document.removeEventListener('fullscreenchange', on)
      document.removeEventListener('webkitfullscreenchange', on)
    }
  }, [])
  useEffect(() => {
    if (!pseudoFs) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onEsc = (e: KeyboardEvent) => e.key === 'Escape' && setPseudoFs(false)
    window.addEventListener('keydown', onEsc)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onEsc)
    }
  }, [pseudoFs])
  const full = fs || pseudoFs

  async function toggleFullscreen() {
    const el = wrap.current as (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void }) | null
    const d = document as Document & { webkitExitFullscreen?: () => void }
    if (pseudoFs) return setPseudoFs(false)
    if (fs) {
      try {
        screen.orientation?.unlock?.()
      } catch {
        /* qo'llanmaydi */
      }
      if (document.exitFullscreen) await document.exitFullscreen().catch(() => {})
      else d.webkitExitFullscreen?.()
      return
    }
    if (!el) return
    try {
      if (el.requestFullscreen) await el.requestFullscreen()
      else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen()
      else throw new Error('no fullscreen')
      // Telefonda videoni gorizontal holatga burish (Android Chrome qo'llaydi)
      const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }
      await o?.lock?.('landscape').catch(() => {})
    } catch {
      setPseudoFs(true)
    }
  }

  // Bosib turganda 2x
  function holdStart() {
    held.current = false
    holdTimer.current = setTimeout(() => {
      held.current = true
      rateBeforeHold.current = player.current?.getPlaybackRate() ?? rate
      player.current?.setPlaybackRate(2)
      if (player.current?.getPlayerState() !== 1) player.current?.playVideo()
      setBoost(true)
    }, 280)
  }
  function holdEnd(tap: boolean) {
    if (holdTimer.current) clearTimeout(holdTimer.current)
    if (held.current) {
      player.current?.setPlaybackRate(rateBeforeHold.current)
      setBoost(false)
    } else if (tap) toggle()
    held.current = false
  }

  return (
    <div
      ref={wrap}
      className={`overflow-hidden bg-black ${full ? 'flex h-full w-full flex-col' : 'rounded-2xl'} ${pseudoFs ? 'pt-safe fixed inset-0 z-[100] h-dvh' : ''}`}
    >
      <div className={`relative ${full ? 'min-h-0 flex-1' : 'aspect-video'}`}>
        <div ref={host} className="absolute inset-0 [&_iframe]:h-full [&_iframe]:w-full" />
        {/* Ustidagi qatlam: bosish — pauza, bosib turish — 2x */}
        <div
          className="absolute inset-0 cursor-pointer select-none"
          onPointerDown={holdStart}
          onPointerUp={() => holdEnd(true)}
          onPointerLeave={() => holdEnd(false)}
          onPointerCancel={() => holdEnd(false)}
          onContextMenu={(e) => e.preventDefault()}
        />
        {boost && (
          <div className="pointer-events-none absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/70 px-3 py-1 text-sm font-semibold text-white">
            <FastForward size={14} /> 2x
          </div>
        )}
        {!playing && ready && !boost && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <span className="grid size-16 place-items-center rounded-full bg-black/60 text-white">
              <Play size={30} className="ml-1" />
            </span>
          </div>
        )}
      </div>

      <div className="space-y-2 bg-slate-900 px-3 py-2 text-white">
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.5}
          value={time}
          onChange={(e) => seek(Number(e.target.value))}
          className="w-full cursor-pointer accent-brand-500"
          aria-label="Video joyi"
        />
        <div className="flex flex-wrap items-center gap-1 text-sm">
          <button className="rounded-lg p-1.5 hover:bg-white/10" onClick={() => seek(time - 5)} title="5 s orqaga (←)">
            <RotateCcw size={18} />
          </button>
          <button className="rounded-lg p-1.5 hover:bg-white/10" onClick={toggle} title="Probel">
            {playing ? <Pause size={20} /> : <Play size={20} />}
          </button>
          <button className="rounded-lg p-1.5 hover:bg-white/10" onClick={() => seek(time + 5)} title="5 s oldinga (→)">
            <RotateCw size={18} />
          </button>
          <span className="ml-1 tabular-nums text-slate-300">
            {fmtTime(time)} / {fmtTime(duration)}
          </span>
          <button
            className={`ml-auto flex items-center gap-1 rounded-lg px-2 py-1 text-xs select-none ${boost ? 'bg-brand-600' : 'hover:bg-white/10'}`}
            onPointerDown={holdStart}
            onPointerUp={() => holdEnd(false)}
            onPointerLeave={() => holdEnd(false)}
            title="Bosib turing — 2x tezlik"
          >
            <FastForward size={14} /> Bosib turing 2x
          </button>
          <select className="rounded-lg bg-white/10 px-1.5 py-1 text-xs" value={rate} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="Tezlik">
            {RATES.map((r) => (
              <option key={r} value={r} className="text-black">
                {r}x
              </option>
            ))}
          </select>
          <button
            className="rounded-lg p-1.5 hover:bg-white/10"
            onClick={() => void toggleFullscreen()}
            title={full ? "To'liq ekrandan chiqish" : "To'liq ekran"}
          >
            {full ? <Minimize size={18} /> : <Maximize size={18} />}
          </button>
        </div>
      </div>
    </div>
  )
}
