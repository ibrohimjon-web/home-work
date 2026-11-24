import { Construction } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'

export default function ComingSoon({ title, stage }: { title: string; stage: number }) {
  return (
    <div className="space-y-6">
      <PageHeader title={title} />
      <div className="card flex flex-col items-center gap-3 px-6 py-16 text-center">
        <Construction size={40} className="text-amber-500" />
        <p className="font-medium">Bu bo'lim {stage}-bosqichda tayyor bo'ladi.</p>
        <p className="max-w-md text-sm text-slate-500">Menyu va marshrut tayyor, funksiyalar keyingi bosqichlarda qo'shiladi.</p>
      </div>
    </div>
  )
}
