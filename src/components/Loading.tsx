import { LoaderCircle } from 'lucide-react'

/** Ma'lumot serverdan kelayotganda ko'rsatiladi (yangi qurilmada birinchi ochilish biroz vaqt oladi) */
export function Loading({ label = 'Darslar yuklanmoqda…', compact = false }: { label?: string; compact?: boolean }) {
  return (
    <div role="status" aria-live="polite" className={`flex flex-col items-center justify-center gap-2 text-center ${compact ? 'py-4' : 'py-12'}`}>
      <LoaderCircle size={compact ? 22 : 30} className="animate-spin text-brand-500" />
      <p className="text-sm font-medium text-slate-600 dark:text-slate-300">{label}</p>
      {!compact && <p className="max-w-xs text-xs text-slate-400">Birinchi marta ochilganda biroz vaqt olishi mumkin, keyin tez ochiladi.</p>}
    </div>
  )
}
