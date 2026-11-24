import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Loader2, ZoomIn, ZoomOut } from 'lucide-react'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'

let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null
async function loadPdfjs() {
  if (!pdfjsPromise)
    pdfjsPromise = (async () => {
      const pdfjs = await import('pdfjs-dist')
      const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default
      return pdfjs
    })()
  return pdfjsPromise
}

export async function openPdf(data: Blob | ArrayBuffer): Promise<PDFDocumentProxy> {
  const pdfjs = await loadPdfjs()
  const buf = data instanceof Blob ? await data.arrayBuffer() : data
  return pdfjs.getDocument({ data: new Uint8Array(buf) }).promise
}

/** pdf.js bilan sahifama-sahifa ko'rsatish (telefonda ham ishlaydi) */
export function PdfViewer({ blob, initialPage = 1, className = '' }: { blob: Blob | null; initialPage?: number; className?: string }) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [page, setPage] = useState(initialPage)
  const [scale, setScale] = useState(1)
  const [error, setError] = useState<string | null>(null)
  const [rendering, setRendering] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const [pageInput, setPageInput] = useState(String(initialPage))

  useEffect(() => {
    if (!blob) return
    let cancelled = false
    let loaded: PDFDocumentProxy | null = null
    setError(null)
    openPdf(blob)
      .then((d) => {
        loaded = d
        if (!cancelled) setDoc(d)
      })
      .catch((e) => !cancelled && setError("PDF'ni ochib bo'lmadi: " + (e instanceof Error ? e.message : String(e))))
    return () => {
      cancelled = true
      void loaded?.loadingTask.destroy()
    }
  }, [blob])

  useEffect(() => setPage(initialPage), [initialPage])
  useEffect(() => setPageInput(String(page)), [page])

  useEffect(() => {
    if (!doc || !canvasRef.current || !boxRef.current) return
    let task: RenderTask | null = null
    let cancelled = false
    setRendering(true)
    ;(async () => {
      const p = await doc.getPage(Math.min(Math.max(page, 1), doc.numPages))
      if (cancelled) return
      const base = p.getViewport({ scale: 1 })
      // p-1 (8px) va ehtimoliy vertikal scrollbar uchun joy qoldiramiz
      const fit = (boxRef.current!.clientWidth - 24) / base.width
      const vp = p.getViewport({ scale: fit * scale * (window.devicePixelRatio || 1) })
      const canvas = canvasRef.current!
      canvas.width = vp.width
      canvas.height = vp.height
      canvas.style.width = `${vp.width / (window.devicePixelRatio || 1)}px`
      task = p.render({ canvas, viewport: vp })
      await task.promise.catch(() => {})
      if (!cancelled) setRendering(false)
    })()
    return () => {
      cancelled = true
      task?.cancel()
    }
  }, [doc, page, scale])

  const go = (n: number) => doc && setPage(Math.min(Math.max(n, 1), doc.numPages))

  if (error) return <div className="p-6 text-sm text-rose-600">{error}</div>
  return (
    <div className={`flex min-h-0 flex-col ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-2 py-1.5 text-sm dark:border-slate-800">
        <div className="flex items-center gap-1">
          <button className="btn-ghost !p-1.5" onClick={() => go(page - 1)} disabled={!doc || page <= 1} aria-label="Oldingi sahifa">
            <ChevronLeft size={18} />
          </button>
          <input
            className="input !w-14 !px-1 !py-1 text-center"
            value={pageInput}
            onChange={(e) => setPageInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && go(Number(pageInput) || 1)}
            onBlur={() => go(Number(pageInput) || page)}
            aria-label="Sahifa raqami"
          />
          <span className="text-slate-500">/ {doc?.numPages ?? '…'}</span>
          <button className="btn-ghost !p-1.5" onClick={() => go(page + 1)} disabled={!doc || page >= doc.numPages} aria-label="Keyingi sahifa">
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="flex items-center gap-1">
          {rendering && <Loader2 size={16} className="animate-spin text-slate-400" />}
          <button className="btn-ghost !p-1.5" onClick={() => setScale((s) => Math.max(0.5, s - 0.25))} aria-label="Kichraytirish">
            <ZoomOut size={18} />
          </button>
          <span className="w-10 text-center text-xs text-slate-500">{Math.round(scale * 100)}%</span>
          <button className="btn-ghost !p-1.5" onClick={() => setScale((s) => Math.min(3, s + 0.25))} aria-label="Kattalashtirish">
            <ZoomIn size={18} />
          </button>
        </div>
      </div>
      <div ref={boxRef} className="min-h-0 flex-1 overflow-auto bg-slate-100 p-1 dark:bg-slate-950">
        {!doc ? (
          <div className="flex h-40 items-center justify-center text-sm text-slate-500">
            <Loader2 size={18} className="mr-2 animate-spin" /> PDF ochilmoqda…
          </div>
        ) : (
          <canvas ref={canvasRef} className="mx-auto block bg-white shadow" />
        )}
      </div>
    </div>
  )
}
