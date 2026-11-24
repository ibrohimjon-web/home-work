import { AlertTriangle, Loader2 } from 'lucide-react'
import { useApp } from '@/context/AppProvider'

export function StatusBanner() {
  const { status, error, seedProgress } = useApp()

  if (status === 'offline-demo')
    return (
      <div className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900 md:px-8 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
        <AlertTriangle size={18} className="mt-0.5 shrink-0" />
        <span>
          Firebase hali sozlanmagan — ilova namoyish rejimida (faqat ko'rish). <code>.env</code> faylini to'ldiring,
          qadamlar <code>README.md</code> da.
        </span>
      </div>
    )

  // Oddiy ochilishda (seed allaqachon bajarilgan) banner ko'rsatilmaydi — faqat birinchi yuklashda
  if ((status === 'loading' || status === 'seeding') && seedProgress)
    return (
      <div className="flex items-center gap-2 border-b border-brand-100 bg-brand-50 px-4 py-2 text-sm text-brand-800 md:px-8 dark:border-brand-900 dark:bg-brand-950/40 dark:text-brand-200">
        <Loader2 size={16} className="animate-spin" />
        {status === 'loading'
          ? 'Ulanmoqda…'
          : seedProgress
            ? `Birinchi ishga tushirish: ma'lumotlar yuklanmoqda (${seedProgress[0]}/${seedProgress[1]})`
            : 'Tekshirilmoqda…'}
      </div>
    )

  if (error)
    return (
      <div className="flex items-start gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-900 md:px-8 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200">
        <AlertTriangle size={18} className="mt-0.5 shrink-0" />
        <span>{error}</span>
      </div>
    )

  return null
}
