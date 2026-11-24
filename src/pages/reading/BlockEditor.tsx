import { useState } from 'react'
import { ArrowDown, ArrowUp, Loader2, Plus, Save, Trash2, X } from 'lucide-react'
import { CropImage } from '@/components/reading/CropImage'
import type { BlockType, ReadingBlock, ReadingContent, ReadingPage } from '@/services/reading'

const TYPE_LABEL: Record<BlockType, string> = { heading: 'Sarlavha', paragraph: 'Paragraf', figure: 'Rasm', note: 'Izoh' }

/** OCR natijasini qo'lda tuzatish: bloklar tartibi, turi, matni, yashirinligi */
export function BlockEditor({
  content,
  pages,
  urls,
  onSave,
  onCancel,
}: {
  content: ReadingContent
  pages: ReadingPage[]
  urls: Record<string, string>
  onSave: (c: ReadingContent) => Promise<void>
  onCancel: () => void
}) {
  const [title, setTitle] = useState(content.title)
  const [subtitle, setSubtitle] = useState(content.subtitle ?? '')
  const [blocks, setBlocks] = useState<ReadingBlock[]>(content.blocks.map((b) => ({ ...b })))
  const [busy, setBusy] = useState(false)

  const upd = (i: number, p: Partial<ReadingBlock>) => setBlocks((bs) => bs.map((b, k) => (k === i ? { ...b, ...p } : b)))
  const move = (i: number, d: number) =>
    setBlocks((bs) => {
      const j = i + d
      if (j < 0 || j >= bs.length) return bs
      const n = [...bs]
      ;[n[i], n[j]] = [n[j], n[i]]
      return n
    })

  return (
    <div className="space-y-4">
      <div className="card grid gap-3 p-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium">Sarlavha</span>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-medium">Ikkinchi sarlavha</span>
          <input className="input" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />
        </label>
        <p className="text-xs text-slate-500 sm:col-span-2">
          Matnda <code>*kursiv*</code> va <code>**qalin**</code> ishlatish mumkin. «Yashirin» — javob qismi, «Javobni ko'rsatish» bosilganda chiqadi.
        </p>
      </div>

      <ol className="space-y-2">
        {blocks.map((b, i) => {
          const p = b.page !== undefined ? pages[b.page] : undefined
          return (
            <li key={i} className={`card space-y-2 p-3 ${b.hidden ? 'border-emerald-300 dark:border-emerald-800' : ''}`}>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="w-6 text-right text-xs text-slate-400">{i + 1}</span>
                <select className="input !w-auto !py-1 text-xs" value={b.type} onChange={(e) => upd(i, { type: e.target.value as BlockType })}>
                  {(Object.keys(TYPE_LABEL) as BlockType[]).map((t) => (
                    <option key={t} value={t}>
                      {TYPE_LABEL[t]}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-1.5 text-xs">
                  <input type="checkbox" className="accent-emerald-600" checked={!!b.hidden} onChange={(e) => upd(i, { hidden: e.target.checked || undefined })} />
                  Yashirin
                </label>
                <span className="ml-auto flex">
                  <button className="btn-ghost !p-1.5" onClick={() => move(i, -1)} disabled={i === 0} title="Yuqoriga">
                    <ArrowUp size={15} />
                  </button>
                  <button className="btn-ghost !p-1.5" onClick={() => move(i, 1)} disabled={i === blocks.length - 1} title="Pastga">
                    <ArrowDown size={15} />
                  </button>
                  <button
                    className="btn-ghost !p-1.5"
                    onClick={() => setBlocks((bs) => [...bs.slice(0, i + 1), { type: 'paragraph', text: '' }, ...bs.slice(i + 1)])}
                    title="Ostiga paragraf qo'shish"
                  >
                    <Plus size={15} />
                  </button>
                  <button className="btn-ghost !p-1.5 text-rose-600" onClick={() => setBlocks((bs) => bs.filter((_, k) => k !== i))} title="O'chirish">
                    <Trash2 size={15} />
                  </button>
                </span>
              </div>
              <div className={b.type === 'figure' && p && b.box ? 'grid gap-3 sm:grid-cols-[160px_1fr]' : ''}>
                {b.type === 'figure' && p && b.box && urls[p.fileId] && <CropImage url={urls[p.fileId]} box={b.box} pageW={p.width} pageH={p.height} alt={b.text} />}
                <textarea
                  className={`input ${b.type === 'heading' ? 'font-semibold' : ''}`}
                  rows={b.type === 'paragraph' ? 4 : 1}
                  value={b.text}
                  placeholder={b.type === 'figure' ? 'Rasm izohi' : ''}
                  onChange={(e) => upd(i, { text: e.target.value })}
                />
              </div>
            </li>
          )
        })}
      </ol>

      <div className="sticky bottom-20 flex justify-end gap-2 md:bottom-4">
        <button className="btn-outline bg-white dark:bg-slate-900" onClick={onCancel}>
          <X size={16} /> Bekor qilish
        </button>
        <button
          className="btn-primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await onSave({ title: title.trim(), subtitle: subtitle.trim() || undefined, blocks: blocks.filter((x) => x.text.trim() || x.type === 'figure') })
            } finally {
              setBusy(false)
            }
          }}
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Saqlash
        </button>
      </div>
    </div>
  )
}
