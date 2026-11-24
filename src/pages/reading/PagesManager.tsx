import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, GripVertical, Loader2, RotateCw, Sparkles, Trash2, Upload } from 'lucide-react'
import { useUi } from '@/context/UiProvider'
import { rotateImage } from '@/lib/image'
import { addPageImage, pageBlob, removePageImage, replacePageImage, type ReadingPage } from '@/services/reading'

export function PagesManager({
  pages,
  urls,
  onChange,
  onOcr,
  ocrBusy,
  hasContent,
}: {
  pages: ReadingPage[]
  urls: Record<string, string>
  onChange: (pages: ReadingPage[]) => Promise<void>
  onOcr: () => void
  ocrBusy: boolean
  hasContent: boolean
}) {
  const { toast, confirm } = useUi()
  const input = useRef<HTMLInputElement>(null)
  const [autoRotate, setAutoRotate] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [rotating, setRotating] = useState<string | null>(null)
  const [drag, setDrag] = useState<number | null>(null)

  async function upload(files: FileList) {
    const list = [...files].filter((f) => f.type.startsWith('image/'))
    let current = [...pages]
    for (let i = 0; i < list.length; i++) {
      try {
        const p = await addPageImage(list[i], {
          autoRotate,
          onStage: (s) => setBusy(`${i + 1}/${list.length}: ${s}`),
          onProgress: (x) => setBusy(`${i + 1}/${list.length}: yuklanmoqda ${Math.round(x * 100)}%`),
        })
        current = [...current, p]
        await onChange(current)
      } catch (e) {
        toast(`${list[i].name}: ` + (e instanceof Error ? e.message : String(e)), 'error')
      }
    }
    setBusy(null)
    if (input.current) input.current.value = ''
    if (list.length) toast(`${list.length} ta rasm qo'shildi${hasContent ? ' — matnni qayta yaratishni unutmang' : ''}`)
  }

  async function move(from: number, to: number) {
    if (to < 0 || to >= pages.length || from === to) return
    const next = [...pages]
    const [x] = next.splice(from, 1)
    next.splice(to, 0, x)
    await onChange(next)
  }

  async function rotate(i: number) {
    const p = pages[i]
    setRotating(p.fileId)
    try {
      const r = await rotateImage(await pageBlob(p), 90)
      const np = await replacePageImage(p, r.blob, r.width, r.height)
      await onChange(pages.map((x, k) => (k === i ? np : x)))
      if (hasContent) toast("Rasm burildi. Rasm qirqimlari to'g'ri chiqishi uchun matnni qayta yarating.", 'info')
    } catch (e) {
      toast('Xato: ' + (e instanceof Error ? e.message : String(e)), 'error')
    } finally {
      setRotating(null)
    }
  }

  async function remove(i: number) {
    const ok = await confirm({ title: "Rasmni o'chirish", message: `${i + 1}-sahifa rasmi o'chirilsinmi?`, confirmText: "O'chirish", danger: true })
    if (!ok) return
    const p = pages[i]
    await onChange(pages.filter((_, k) => k !== i))
    await removePageImage(p).catch(() => {})
  }

  return (
    <div className="space-y-4">
      <section className="card flex flex-wrap items-center gap-3 p-4">
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => e.target.files?.length && upload(e.target.files)} />
        <button className="btn-primary" onClick={() => input.current?.click()} disabled={!!busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />} Rasm yuklash
        </button>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-brand-600" checked={autoRotate} onChange={(e) => setAutoRotate(e.target.checked)} />
          AI bilan avtomatik burish
        </label>
        {pages.length > 0 && (
          <button className={`${hasContent ? 'btn-outline' : 'btn-primary'} sm:ml-auto`} onClick={onOcr} disabled={ocrBusy || !!busy}>
            {ocrBusy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
            {hasContent ? 'Matnni qayta yaratish' : 'Matnga aylantirish'}
          </button>
        )}
        {busy && <p className="w-full text-sm text-brand-700 dark:text-brand-300">{busy}</p>}
        <p className="w-full text-xs text-slate-500">
          Bir matnga bir nechta rasm (sahifa tartibida). Rasm avtomatik to'g'rilanadi va ~1600px ga kichraytiriladi. Tartibni surib yoki ‹ › bilan o'zgartiring.
        </p>
      </section>

      {pages.length > 0 ? (
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {pages.map((p, i) => (
            <li
              key={p.fileId}
              draggable
              onDragStart={() => setDrag(i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (drag !== null) void move(drag, i)
                setDrag(null)
              }}
              className={`card overflow-hidden ${drag === i ? 'opacity-50' : ''}`}
            >
              <div className="relative aspect-[3/4] bg-slate-100 dark:bg-slate-800">
                {urls[p.fileId] ? (
                  <img src={urls[p.fileId]} alt={`Sahifa ${i + 1}`} className="h-full w-full object-contain" />
                ) : (
                  <div className="flex h-full items-center justify-center">
                    <Loader2 size={18} className="animate-spin text-slate-400" />
                  </div>
                )}
                <span className="absolute top-2 left-2 grid size-7 place-items-center rounded-full bg-black/60 text-xs font-bold text-white">{i + 1}</span>
                <GripVertical size={18} className="absolute top-2 right-2 cursor-grab text-white drop-shadow" />
                {rotating === p.fileId && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                    <Loader2 size={22} className="animate-spin text-white" />
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between px-1 py-1">
                <button className="btn-ghost !p-1.5" onClick={() => move(i, i - 1)} disabled={i === 0} title="Oldinga">
                  <ChevronLeft size={16} />
                </button>
                <button className="btn-ghost !p-1.5" onClick={() => rotate(i)} disabled={!!rotating} title="90° burish">
                  <RotateCw size={16} />
                </button>
                <button className="btn-ghost !p-1.5 text-rose-600" onClick={() => remove(i)} title="O'chirish">
                  <Trash2 size={16} />
                </button>
                <button className="btn-ghost !p-1.5" onClick={() => move(i, i + 1)} disabled={i === pages.length - 1} title="Orqaga">
                  <ChevronRight size={16} />
                </button>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="card p-8 text-center text-sm text-slate-500">Hali rasm yo'q.</p>
      )}
    </div>
  )
}
