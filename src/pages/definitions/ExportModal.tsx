import { useEffect, useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useUi } from '@/context/UiProvider'
import { exportDefinitions, FORMAT_LABELS, type ExportFormat, type LessonGroup } from '@/services/exporters'

export function ExportModal({
  open,
  onClose,
  groups,
  preselect,
}: {
  open: boolean
  onClose: () => void
  groups: LessonGroup[]
  preselect?: number[]
}) {
  const { toast } = useUi()
  const [format, setFormat] = useState<ExportFormat>('xlsx')
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (open) setSelected(new Set(preselect?.length ? preselect : groups.map((g) => g.lesson)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const all = groups.length > 0 && selected.size === groups.length
  const chosen = groups.filter((g) => selected.has(g.lesson))
  const count = chosen.reduce((s, g) => s + g.items.length, 0)

  async function run() {
    setBusy(true)
    try {
      await exportDefinitions(chosen, format)
      toast('Fayl yuklab olindi')
      onClose()
    } catch (e) {
      toast('Eksportda xato: ' + (e instanceof Error ? e.message : String(e)), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Yuklab olish"
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            Bekor qilish
          </button>
          <button className="btn-primary" onClick={run} disabled={busy || !count}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
            Yuklab olish ({count} ta so'z)
          </button>
        </>
      }
    >
      <div className="space-y-5 text-sm">
        <fieldset className="space-y-2">
          <legend className="mb-2 font-medium">Format</legend>
          {(Object.keys(FORMAT_LABELS) as ExportFormat[]).map((f) => (
            <label key={f} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800">
              <input type="radio" name="fmt" checked={format === f} onChange={() => setFormat(f)} className="accent-brand-600" />
              {FORMAT_LABELS[f]}
            </label>
          ))}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="mb-2 flex w-full items-center justify-between font-medium">
            Lessonlar
          </legend>
          <label className="flex items-center gap-2 px-2 font-medium">
            <input
              type="checkbox"
              className="accent-brand-600"
              checked={all}
              onChange={() => setSelected(all ? new Set() : new Set(groups.map((g) => g.lesson)))}
            />
            Hammasi
          </label>
          <div className="grid max-h-56 grid-cols-1 gap-1 overflow-y-auto sm:grid-cols-2">
            {groups.map((g) => (
              <label key={g.lesson} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 hover:bg-slate-50 dark:hover:bg-slate-800">
                <input
                  type="checkbox"
                  className="accent-brand-600"
                  checked={selected.has(g.lesson)}
                  onChange={() => {
                    const s = new Set(selected)
                    if (s.has(g.lesson)) s.delete(g.lesson)
                    else s.add(g.lesson)
                    setSelected(s)
                  }}
                />
                <span className="truncate">
                  Lesson {g.lesson}
                  {g.topic && <span className="text-slate-500"> · {g.topic}</span>}
                </span>
                <span className="ml-auto text-xs text-slate-400">{g.items.length}</span>
              </label>
            ))}
          </div>
          {!groups.length && <p className="text-slate-500">Hali so'z yo'q.</p>}
        </fieldset>
      </div>
    </Modal>
  )
}
