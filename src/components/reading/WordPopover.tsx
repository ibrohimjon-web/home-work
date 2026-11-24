import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BookmarkPlus, Check, Loader2, X } from 'lucide-react'
import { SpeakButton } from '@/components/ui/SpeakButton'
import { useUi } from '@/context/UiProvider'
import { lookupWord, type WordLookup } from '@/services/reading'
import { normWord, saveDefinitions, useDefinitions } from '@/services/definitions'

export interface WordTarget {
  word: string
  sentence: string
  rect: DOMRect
}

/** Bosilgan so'z tarjimasi + "Definitions'ga qo'shish" */
export function WordPopover({ target, lesson, onClose }: { target: WordTarget | null; lesson: number; onClose: () => void }) {
  const { toast } = useUi()
  const { items: defs } = useDefinitions()
  const [data, setData] = useState<WordLookup | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 })

  useEffect(() => {
    if (!target) return
    let alive = true
    setData(null)
    setError(null)
    lookupWord(target.word, target.sentence)
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      alive = false
    }
  }, [target])

  useLayoutEffect(() => {
    if (!target || !box.current) return
    const w = box.current.offsetWidth
    const h = box.current.offsetHeight
    const left = Math.min(Math.max(8, target.rect.left + target.rect.width / 2 - w / 2), window.innerWidth - w - 8)
    const below = target.rect.bottom + 8
    const top = below + h > window.innerHeight - 70 ? Math.max(8, target.rect.top - h - 8) : below
    setPos({ left, top })
  }, [target, data, error])

  useEffect(() => {
    if (!target) return
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) onClose()
    }
    const t = setTimeout(() => {
      window.addEventListener('mousedown', close)
      window.addEventListener('keydown', close)
    })
    window.addEventListener('scroll', onClose, { passive: true, once: true })
    return () => {
      clearTimeout(t)
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', close)
      window.removeEventListener('scroll', onClose)
    }
  }, [target, onClose])

  if (!target) return null
  const headword = data?.lemma || target.word
  const exists = defs.some((d) => d.lesson === lesson && normWord(d.word) === normWord(headword))

  async function add() {
    if (!data) return
    setSaving(true)
    try {
      await saveDefinitions(lesson, [
        { word: headword, wordTranslation: data.translation, definition: data.definition, definitionTranslation: data.definitionTranslation },
      ])
      toast(`«${headword}» Lesson ${lesson} Definitions'ga qo'shildi`)
      onClose()
    } catch (e) {
      toast('Xato: ' + (e instanceof Error ? e.message : String(e)), 'error')
    } finally {
      setSaving(false)
    }
  }

  return createPortal(
    <div ref={box} className="card fixed z-50 w-72 space-y-2 p-3 text-sm shadow-xl" style={{ left: pos.left, top: pos.top }}>
      <div className="flex items-center gap-1">
        <span className="text-base font-semibold">{headword}</span>
        {headword.toLowerCase() !== target.word.toLowerCase() && <span className="text-xs text-slate-400">({target.word})</span>}
        <SpeakButton text={headword} />
        <button className="btn-ghost ml-auto !p-1" onClick={onClose} aria-label="Yopish">
          <X size={16} />
        </button>
      </div>
      {error ? (
        <p className="text-rose-600">{error}</p>
      ) : !data ? (
        <p className="flex items-center gap-2 text-slate-500">
          <Loader2 size={14} className="animate-spin" /> Tarjima qilinmoqda…
        </p>
      ) : (
        <>
          <p className="font-medium text-brand-700 dark:text-brand-300">{data.translation}</p>
          {data.definition && <p className="text-slate-600 dark:text-slate-300">{data.definition}</p>}
          {data.definitionTranslation && <p className="text-xs text-slate-500">{data.definitionTranslation}</p>}
          <button className="btn-outline w-full !py-1.5" onClick={add} disabled={saving || exists}>
            {exists ? <Check size={16} /> : saving ? <Loader2 size={16} className="animate-spin" /> : <BookmarkPlus size={16} />}
            {exists ? `Lesson ${lesson} da bor` : `Definitions'ga qo'shish (L${lesson})`}
          </button>
        </>
      )}
    </div>,
    document.body,
  )
}
