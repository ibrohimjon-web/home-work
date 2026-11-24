import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useUi } from '@/context/UiProvider'
import { updateDefinition } from '@/services/definitions'
import type { Definition } from '@/types'

export function EditDefinitionModal({ item, onClose }: { item: Definition | null; onClose: () => void }) {
  const { toast } = useUi()
  const [form, setForm] = useState<Definition | null>(item)
  const [busy, setBusy] = useState(false)
  useEffect(() => setForm(item), [item])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!form || !form.word.trim()) return
    setBusy(true)
    try {
      await updateDefinition(form.id, {
        lesson: form.lesson,
        word: form.word.trim(),
        wordTranslation: form.wordTranslation.trim(),
        definition: form.definition.trim(),
        definitionTranslation: form.definitionTranslation.trim(),
      })
      toast('Saqlandi')
      onClose()
    } catch (err) {
      toast('Xato: ' + (err instanceof Error ? err.message : String(err)), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={!!item}
      onClose={onClose}
      title="So'zni tahrirlash"
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            Bekor qilish
          </button>
          <button className="btn-primary" form="edit-def" disabled={busy}>
            {busy && <Loader2 size={16} className="animate-spin" />} Saqlash
          </button>
        </>
      }
    >
      {form && (
        <form id="edit-def" onSubmit={save} className="grid gap-3 text-sm">
          <div className="grid grid-cols-[1fr_110px] gap-3">
            <label className="space-y-1">
              <span className="font-medium">So'z</span>
              <input className="input" value={form.word} onChange={(e) => setForm({ ...form, word: e.target.value })} autoFocus />
            </label>
            <label className="space-y-1">
              <span className="font-medium">Lesson</span>
              <input type="number" min={1} className="input" value={form.lesson} onChange={(e) => setForm({ ...form, lesson: Math.max(1, Number(e.target.value) || 1) })} />
            </label>
          </div>
          <label className="space-y-1">
            <span className="font-medium">So'z tarjimasi</span>
            <input className="input" value={form.wordTranslation} onChange={(e) => setForm({ ...form, wordTranslation: e.target.value })} />
          </label>
          <label className="space-y-1">
            <span className="font-medium">Definition</span>
            <textarea rows={3} className="input" value={form.definition} onChange={(e) => setForm({ ...form, definition: e.target.value })} />
          </label>
          <label className="space-y-1">
            <span className="font-medium">Definition tarjimasi</span>
            <textarea rows={3} className="input" value={form.definitionTranslation} onChange={(e) => setForm({ ...form, definitionTranslation: e.target.value })} />
          </label>
        </form>
      )}
    </Modal>
  )
}
