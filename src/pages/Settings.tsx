import { useRef, useState } from 'react'
import { DatabaseBackup, Download, Loader2, Monitor, Moon, Sun, Upload } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { useUi } from '@/context/UiProvider'
import { useTheme, type ThemeMode } from '@/hooks/useTheme'
import { isFirebaseConfigured } from '@/lib/firebase'
import { backupSummary, exportAll, importAll, parseBackup } from '@/services/backup'
import { download } from '@/services/exporters'

const NAMES: Record<string, string> = {
  lessons: 'Lessonlar',
  definitions: 'Definitions',
  destinationUnits: 'Destination unitlari',
  destinationWords: "Destination so'zlari",
  destinationExercises: 'Destination mashqlari',
  testResults: 'Test natijalari',
  testSentences: 'Test gaplari (AI)',
  listening: 'Listening (matnlar)',
  recent: 'Davom ettirish',
  readings: 'Reading matnlari',
  wordLookups: "So'z tarjimalari (AI)",
  murphyUnits: 'Murphy unitlari',
  murphyProgress: 'Murphy progress',
  murphyVideos: 'Murphy videolari',
  presentations: 'Taqdimotlar',
  meta: 'Xizmat ma’lumotlari',
}

export default function Settings() {
  const { mode, setMode } = useTheme()
  const { confirm, toast } = useUi()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<string | null>(null)

  async function doExport() {
    setBusy('Tayyorlanmoqda…')
    try {
      const b = await exportAll((n) => setBusy(`O'qilmoqda: ${NAMES[n] ?? n}`))
      download(new Blob([JSON.stringify(b)], { type: 'application/json' }), `homework-backup-${new Date().toISOString().slice(0, 10)}.json`)
      toast("Zaxira yuklab olindi")
    } catch (e) {
      toast('Xato: ' + (e instanceof Error ? e.message : String(e)), 'error')
    } finally {
      setBusy(null)
    }
  }

  async function doImport(f: File) {
    try {
      const b = parseBackup(await f.text())
      const sum = backupSummary(b)
      const ok = await confirm({
        title: 'Zaxirani tiklash',
        message: (
          <div className="space-y-2">
            <p>Zaxira sanasi: {new Date(b.exportedAt).toLocaleString('uz')}</p>
            <ul className="list-disc pl-5">
              {sum.map((s) => (
                <li key={s.name}>
                  {NAMES[s.name] ?? s.name}: {s.count}
                </li>
              ))}
            </ul>
            <p className="text-slate-500">Zaxiradagi yozuvlar tiklanadi (bir xil ID'li yozuvlar zaxiradagi holatga qaytadi). Zaxirada yo'q yangi yozuvlar o'chirilmaydi.</p>
          </div>
        ),
        confirmText: 'Tiklash',
      })
      if (!ok) return
      setBusy('Tiklanmoqda…')
      const n = await importAll(b, (d, t) => setBusy(`Tiklanmoqda… ${d}/${t}`))
      toast(`${n} ta yozuv tiklandi`)
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setBusy(null)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const themes: Array<[ThemeMode, string, typeof Sun]> = [
    ['light', "Yorug'", Sun],
    ['dark', "Qorong'i", Moon],
    ['system', 'Tizim', Monitor],
  ]

  return (
    <div className="space-y-6">
      <PageHeader title="Sozlamalar" />

      <section className="card space-y-3 p-5">
        <h2 className="font-semibold">Mavzu</h2>
        <div className="flex flex-wrap gap-2">
          {themes.map(([m, label, Icon]) => (
            <button key={m} className={mode === m ? 'btn-primary' : 'btn-outline'} onClick={() => setMode(m)}>
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="flex items-center gap-2 font-semibold">
          <DatabaseBackup size={18} className="text-brand-500" /> To'liq zaxira
        </h2>
        <p className="text-sm text-slate-500">
          Hamma ma'lumot (lessonlar, Definitions, Destination va keyingi bo'limlar) bitta JSON faylga saqlanadi. Shu faylni keyin qaytadan tiklash
          mumkin. Yuklangan fayllar (PDF, audio, rasm) hajmi katta bo'lgani uchun zaxiraga kirmaydi.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" onClick={doExport} disabled={!!busy || !isFirebaseConfigured}>
            <Download size={16} /> Zaxirani yuklab olish
          </button>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
          <button className="btn-outline" onClick={() => fileRef.current?.click()} disabled={!!busy || !isFirebaseConfigured}>
            <Upload size={16} /> Zaxiradan tiklash
          </button>
        </div>
        {busy && (
          <p className="flex items-center gap-2 text-sm text-brand-700 dark:text-brand-300">
            <Loader2 size={16} className="animate-spin" /> {busy}
          </p>
        )}
      </section>
    </div>
  )
}
