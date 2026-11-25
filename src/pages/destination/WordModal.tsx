import { useEffect, useState } from 'react'
import { Loader2, Trash2 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useUi } from '@/context/UiProvider'
import { addWord, deleteWord, SECTION_ORDER, updateWord } from '@/services/destination'
import type { DestinationSectionTitle, DestinationWord } from '@/types'

type Draft = Omit<DestinationWord, 'id' | 'order' | 'learned' | 'sectionIndex'> & { id?: string }

/** So'zni tahrirlash yoki yangi so'z qo'shish */
export function WordModal({
  open,
  word,
  unit,
  defaultSection,
  nextOrder,
  onClose,
}: {
  open: boolean
  word: DestinationWord | null
  unit: number
  defaultSection: DestinationSectionTitle
  nextOrder: (section: DestinationSectionTitle) => number
  onClose: () => void
}) {
  const { toast, confirm } = useUi()
  const [d, setD] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setD(
      word
        ? { ...word }
        : { unit, section: defaultSection, word: '', translation: '', example: '', exampleTranslation: '', group: null },
    )
  }, [open, word, unit, defaultSection])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!d || !d.word.trim()) return
    setBusy(true)
    try {
      const data = {
        unit: d.unit,
        section: d.section,
        word: d.word.trim(),
        translation: d.translation.trim(),
        example: d.example.trim(),
        exampleTranslation: d.exampleTranslation.trim(),
        group: d.section === 'Word patterns' ? d.group || null : null,
      }
      if (d.id) await updateWord(d.id, { ...data, sectionIndex: SECTION_ORDER.indexOf(d.section) })
      else await addWord(data, nextOrder(d.section))
      toast(d.id ? 'Saqlandi' : "So'z qo'shildi")
      onClose()
    } catch (err) {
      toast('Xato: ' + (err instanceof Error ? err.message : String(err)), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!d?.id) return
    const ok = await confirm({ title: "So'zni o'chirish", message: <><b>{d.word}</b> o'chirilsinmi? Bu amalni qaytarib bo'lmaydi.</>, confirmText: "O'chirish", danger: true })
    if (!ok) return
    await deleteWord(d.id)
    toast("O'chirildi")
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={word ? "So'zni tahrirlash" : "Yangi so'z"}
      footer={
        <>
          {word && (
            <button className="btn-ghost mr-auto text-rose-600" onClick={remove} type="button">
              <Trash2 size={16} /> O'chirish
            </button>
          )}
          <button className="btn-ghost" onClick={onClose}>
            Bekor qilish
          </button>
          <button className="btn-primary" form="dest-word" disabled={busy}>
            {busy && <Loader2 size={16} className="animate-spin" />} Saqlash
          </button>
        </>
      }
    >
      {d && (
        <form id="dest-word" onSubmit={save} className="grid gap-3 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="font-medium">Sarlavha</span>
              <select className="input" value={d.section} onChange={(e) => setD({ ...d, section: e.target.value as DestinationSectionTitle })}>
                {SECTION_ORDER.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            {d.section === 'Word patterns' && (
              <label className="space-y-1">
                <span className="font-medium">Guruh</span>
                <select className="input" value={d.group ?? ''} onChange={(e) => setD({ ...d, group: e.target.value || null })}>
                  <option value="">—</option>
                  <option value="adjectives">adjectives</option>
                  <option value="verbs">verbs</option>
                  <option value="nouns">nouns</option>
                </select>
              </label>
            )}
          </div>
          <label className="space-y-1">
            <span className="font-medium">So'z</span>
            <input className="input" value={d.word} onChange={(e) => setD({ ...d, word: e.target.value })} autoFocus />
          </label>
          <label className="space-y-1">
            <span className="font-medium">Tarjima</span>
            <input className="input" value={d.translation} onChange={(e) => setD({ ...d, translation: e.target.value })} />
          </label>
          <label className="space-y-1">
            <span className="font-medium">Misol gap</span>
            <textarea className="input" rows={2} value={d.example} onChange={(e) => setD({ ...d, example: e.target.value })} />
          </label>
          <label className="space-y-1">
            <span className="font-medium">Misol tarjimasi</span>
            <textarea className="input" rows={2} value={d.exampleTranslation} onChange={(e) => setD({ ...d, exampleTranslation: e.target.value })} />
          </label>
        </form>
      )}
    </Modal>
  )
}
