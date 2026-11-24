import { useMemo, useState } from 'react'
import { Download, Link2, Loader2, Trash2 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useUi } from '@/context/UiProvider'
import {
  deleteVideo,
  fetchPlaylist,
  fetchVideoTitle,
  parseYouTubeId,
  saveVideos,
  setVideoUnit,
  unitFromTitle,
  useMurphyVideos,
} from '@/services/murphy'

export const PLAYLIST_ID = 'PLmhDQl_rIXMz1-kG29osCFVCi4DniKxmB'
const API_KEY = import.meta.env.VITE_YOUTUBE_API_KEY

/** Pleylistdan import (API kaliti bilan) yoki havolalarni qo'lda joylash; unitga biriktirish */
export function VideosModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { items } = useMurphyVideos()
  const { toast, confirm } = useUi()
  const [busy, setBusy] = useState<string | null>(null)
  const [links, setLinks] = useState('')
  const [filter, setFilter] = useState<'all' | 'unassigned'>('all')

  const list = useMemo(
    () => [...items].filter((v) => filter === 'all' || v.unit === null).sort((a, b) => a.order - b.order),
    [items, filter],
  )
  const unassigned = items.filter((v) => v.unit === null).length

  async function importPlaylist() {
    if (!API_KEY) return
    setBusy('Pleylist o‘qilmoqda…')
    try {
      const vids = await fetchPlaylist(PLAYLIST_ID, API_KEY)
      const existing = new Map(items.map((v) => [v.id, v]))
      // Qo'lda biriktirilgan unitlar o'zgarmaydi
      await saveVideos(vids.map((v) => ({ id: v.id, title: v.title, unit: existing.get(v.id)?.unit ?? unitFromTitle(v.title) })))
      toast(`${vids.length} ta video olindi`)
    } catch (e) {
      toast('Pleylistni o‘qib bo‘lmadi: ' + (e instanceof Error ? e.message : String(e)), 'error')
    } finally {
      setBusy(null)
    }
  }

  async function addLinks() {
    const lines = links.split(/\s+/).map(parseYouTubeId).filter((x): x is string => !!x)
    const uniq = [...new Set(lines)].filter((id) => !items.some((v) => v.id === id))
    if (!uniq.length) return toast("Yangi YouTube havolasi topilmadi", 'error')
    setBusy('Video nomlari olinmoqda…')
    try {
      const withTitles = []
      for (const id of uniq) {
        const title = await fetchVideoTitle(id)
        withTitles.push({ id, title: title || id, unit: unitFromTitle(title) })
      }
      await saveVideos(withTitles, items.length)
      setLinks('')
      toast(`${withTitles.length} ta video qo'shildi`)
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Murphy videolari" size="xl">
      <div className="space-y-5 text-sm">
        <section className="space-y-2">
          <h3 className="font-semibold">YouTube pleylist</h3>
          {API_KEY ? (
            <button className="btn-primary" onClick={importPlaylist} disabled={!!busy}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Pleylistdan olish
            </button>
          ) : (
            <p className="text-slate-500">
              YouTube API kaliti yo'q (<code>.env</code> → <code>VITE_YOUTUBE_API_KEY</code>, README 8-band). Hozircha video havolalarini pastga qo'lda
              joylang — har qatorda bitta.{' '}
              <a className="text-brand-600 hover:underline" href={`https://www.youtube.com/playlist?list=${PLAYLIST_ID}`} target="_blank" rel="noreferrer">
                Pleylistni ochish
              </a>
            </p>
          )}
        </section>

        <section className="space-y-2">
          <h3 className="font-semibold">Havolalarni qo'lda qo'shish</h3>
          <textarea
            className="input font-mono text-xs"
            rows={4}
            value={links}
            onChange={(e) => setLinks(e.target.value)}
            placeholder={'https://www.youtube.com/watch?v=...\nhttps://youtu.be/...'}
          />
          <button className="btn-outline" onClick={addLinks} disabled={!!busy || !links.trim()}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Link2 size={16} />} Qo'shish
          </button>
          <p className="text-xs text-slate-500">Video nomidagi unit raqami (masalan «Unit 12») bo'yicha avtomatik biriktiriladi; mos kelmaganlarini pastda tanlang.</p>
        </section>

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">
              Videolar ({items.length}){unassigned > 0 && <span className="ml-2 text-amber-600">· {unassigned} tasi biriktirilmagan</span>}
            </h3>
            <select className="input !w-auto !py-1 text-xs" value={filter} onChange={(e) => setFilter(e.target.value as 'all' | 'unassigned')}>
              <option value="all">Hammasi</option>
              <option value="unassigned">Biriktirilmaganlar</option>
            </select>
          </div>
          <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
            {list.map((v) => (
              <li key={v.id} className="flex items-center gap-2 px-3 py-2">
                <img src={`https://i.ytimg.com/vi/${v.id}/default.jpg`} alt="" className="h-9 w-12 shrink-0 rounded object-cover" loading="lazy" />
                <span className="min-w-0 flex-1 truncate" title={v.title}>
                  {v.title}
                </span>
                <select
                  className={`input !w-24 !py-1 text-xs ${v.unit === null ? '!border-amber-400' : ''}`}
                  value={v.unit ?? ''}
                  onChange={(e) => setVideoUnit(v.id, e.target.value ? Number(e.target.value) : null)}
                  aria-label="Unit"
                >
                  <option value="">— unit —</option>
                  {Array.from({ length: 145 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      Unit {n}
                    </option>
                  ))}
                </select>
                <button
                  className="btn-ghost !p-1.5 text-rose-600"
                  onClick={async () => {
                    if (await confirm({ title: "Videoni o'chirish", message: `«${v.title}» ro'yxatdan o'chirilsinmi?`, confirmText: "O'chirish", danger: true }))
                      await deleteVideo(v.id)
                  }}
                  title="O'chirish"
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
            {!list.length && <li className="p-6 text-center text-slate-500">Video yo'q.</li>}
          </ul>
        </section>
      </div>
    </Modal>
  )
}
