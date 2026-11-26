import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft, Eye, EyeOff, Loader2, Pencil, RefreshCw, Save, Sparkles, X } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { AudioPlayer, type AudioPlayerHandle } from '@/components/AudioPlayer'
import { useUi } from '@/context/UiProvider'
import { getFileBlob, getFileMeta } from '@/services/files'
import {
  fmtTime,
  textToTranscript,
  transcribe,
  transcriptToText,
  updateListening,
  useListening,
  type Segment,
} from '@/services/listening'
import { setRecent } from '@/services/recent'
import { Loading } from '@/components/Loading'

export default function ListeningPlayer() {
  const { id } = useParams()
  const { items, loading } = useListening()
  const item = items.find((i) => i.id === id)
  const { toast, confirm } = useUi()

  const [src, setSrc] = useState<string | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [dl, setDl] = useState(0)
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [time, setTime] = useState(0)
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem('transcript-hidden') === '1'
    } catch {
      return false
    }
  })
  const [editing, setEditing] = useState<string | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  const player = useRef<AudioPlayerHandle>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const userScrolled = useRef(0)

  // Audio faylni yuklash
  const fileId = item?.fileId
  useEffect(() => {
    if (!fileId) return
    let alive = true
    let url: string | null = null
    ;(async () => {
      try {
        const meta = await getFileMeta(fileId)
        if (!meta) throw new Error('Audio fayl topilmadi')
        const b = await getFileBlob(meta, (p) => alive && setDl(p))
        if (!alive) return
        url = URL.createObjectURL(b)
        setBlob(b)
        setSrc(url)
      } catch (e) {
        if (alive) setLoadErr(e instanceof Error ? e.message : String(e))
      }
    })()
    return () => {
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [fileId])

  useEffect(() => {
    try {
      localStorage.setItem('transcript-hidden', hidden ? '1' : '0')
    } catch {
      /* ignore */
    }
  }, [hidden])

  const segs = useMemo<Segment[]>(() => item?.transcript ?? [], [item?.transcript])
  const current = useMemo(() => {
    let k = -1
    for (let i = 0; i < segs.length; i++) if (segs[i].start <= time + 0.15) k = i
    return k
  }, [segs, time])

  // Hozirgi gapni ko'rinadigan joyga surish (foydalanuvchi o'zi aylantirmayotgan bo'lsa)
  useEffect(() => {
    if (current < 0 || hidden || Date.now() - userScrolled.current < 4000) return
    const li = listRef.current?.children[current] as HTMLElement | undefined
    const box = listRef.current?.parentElement
    if (!li || !box) return
    const top = li.offsetTop - box.offsetTop
    if (top < box.scrollTop + 40 || top > box.scrollTop + box.clientHeight - 80) box.scrollTo({ top: top - 60, behavior: 'smooth' })
  }, [current, hidden])

  function persist(t: number, duration: number) {
    if (!item) return
    void updateListening(item.id, { lastPosition: Math.round(t), ...(duration && !item.duration ? { duration } : {}) }).catch(() => {})
    void setRecent('listening', {
      title: item.title,
      subtitle: item.lesson ? `Lesson ${item.lesson}` : undefined,
      url: `/listening/${item.id}`,
      position: Math.round(t),
      duration: Math.round(duration || item.duration),
    }).catch(() => {})
  }

  async function runAi() {
    if (!item || !blob) return
    if (item.transcript?.length) {
      const ok = await confirm({ title: 'Qayta yaratish', message: "Hozirgi matn AI yangi yozgan matn bilan almashtiriladi. Davom etilsinmi?", confirmText: 'Qayta yaratish' })
      if (!ok) return
    }
    setAiBusy(true)
    try {
      const s = await transcribe(blob, item.duration)
      await updateListening(item.id, { transcript: s, transcriptSource: 'ai' })
      toast(`Matn tayyor: ${s.length} ta gap`)
      setHidden(false)
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setAiBusy(false)
    }
  }

  async function saveManual() {
    if (!item || editing === null) return
    const s = textToTranscript(editing)
    await updateListening(item.id, { transcript: s.length ? s : null, transcriptSource: s.length ? 'manual' : null })
    setEditing(null)
    toast('Matn saqlandi')
  }

  if (loading) return <Loading label="Audiolar yuklanmoqda…" />
  if (!item)
    return (
      <p className="py-16 text-center text-slate-500">
        Audio topilmadi. <Link className="text-brand-600" to="/listening">Listening</Link>
      </p>
    )

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link to="/listening" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
        <ArrowLeft size={16} /> Listening
      </Link>
      <PageHeader title={item.title} subtitle={[item.lesson && `Lesson ${item.lesson}`, item.fileName].filter(Boolean).join(' · ')} />

      {loadErr ? (
        <div className="card p-6 text-sm text-rose-600">{loadErr}</div>
      ) : src ? (
        <AudioPlayer ref={player} src={src} initialTime={item.lastPosition} onTime={setTime} onPersist={persist} />
      ) : (
        <div className="card flex flex-col items-center gap-2 p-10 text-sm text-slate-500">
          <Loader2 size={20} className="animate-spin" /> Audio yuklanmoqda… {Math.round(dl * 100)}%
        </div>
      )}

      <p className="text-center text-xs text-slate-400">Probel — pauza · ← → — 5 soniya · Gapni bossangiz audio o'sha joydan boshlanadi</p>

      {/* Matn */}
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h2 className="mr-auto font-semibold">
            Matn{' '}
            {item.transcriptSource && (
              <span className="text-xs font-normal text-slate-500">({item.transcriptSource === 'ai' ? 'AI yozgan' : "qo'lda"})</span>
            )}
          </h2>
          {editing === null && (
            <>
              {segs.length > 0 && (
                <button className="btn-ghost !px-2.5 !py-1.5" onClick={() => setHidden((h) => !h)}>
                  {hidden ? <Eye size={16} /> : <EyeOff size={16} />} {hidden ? "Ko'rsatish" : 'Yashirish'}
                </button>
              )}
              <button className="btn-ghost !px-2.5 !py-1.5" onClick={() => setEditing(segs.length ? transcriptToText(segs) : '')}>
                <Pencil size={16} /> {segs.length ? 'Tahrirlash' : "Qo'lda kiritish"}
              </button>
              <button className={segs.length ? 'btn-outline !px-2.5 !py-1.5' : 'btn-primary !px-2.5 !py-1.5'} onClick={runAi} disabled={aiBusy || !blob}>
                {aiBusy ? <Loader2 size={16} className="animate-spin" /> : segs.length ? <RefreshCw size={16} /> : <Sparkles size={16} />}
                {aiBusy ? 'AI tinglamoqda…' : segs.length ? 'Qayta yaratish' : 'Matnga aylantirish'}
              </button>
            </>
          )}
        </div>

        {editing !== null ? (
          <div className="space-y-3 p-4">
            <p className="text-xs text-slate-500">
              Har qatorda bitta gap: <code>[1:23] Gap matni</code>. Vaqt yozilmasa — gap oldingisi bilan bir vaqtda boshlanadi.
            </p>
            <textarea className="input min-h-72 font-mono text-sm" value={editing} onChange={(e) => setEditing(e.target.value)} autoFocus />
            <div className="flex justify-end gap-2">
              <button className="btn-ghost" onClick={() => setEditing(null)}>
                <X size={16} /> Bekor qilish
              </button>
              <button className="btn-primary" onClick={saveManual}>
                <Save size={16} /> Saqlash
              </button>
            </div>
          </div>
        ) : aiBusy ? (
          <div className="flex flex-col items-center gap-2 p-10 text-center text-sm text-slate-500">
            <Loader2 size={22} className="animate-spin text-brand-500" />
            AI audioni tinglab, gaplarga ajratmoqda. Bu 1–3 daqiqa olishi mumkin…
          </div>
        ) : !segs.length ? (
          <p className="p-8 text-center text-sm text-slate-500">Hali matn yo'q. «Matnga aylantirish» — AI audioni yozib beradi (natija saqlanadi).</p>
        ) : hidden ? (
          <p className="p-8 text-center text-sm text-slate-500">Matn yashirilgan — avval matnsiz tinglang.</p>
        ) : (
          <div className="max-h-[55vh] overflow-y-auto p-2" onWheel={() => (userScrolled.current = Date.now())} onTouchMove={() => (userScrolled.current = Date.now())}>
            <ol ref={listRef} className="space-y-0.5">
              {segs.map((s, i) => (
                <li key={i}>
                  <button
                    onClick={() => player.current?.seek(s.start, true)}
                    className={`flex w-full gap-3 rounded-lg px-3 py-2 text-left transition ${
                      i === current ? 'bg-brand-50 text-brand-900 ring-1 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-100 dark:ring-brand-500/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span className="mt-0.5 w-10 shrink-0 text-right text-xs tabular-nums text-slate-400">{fmtTime(s.start)}</span>
                    <span className="leading-relaxed">{s.text}</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>
    </div>
  )
}
