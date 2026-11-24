import { Volume2 } from 'lucide-react'
import { canSpeak, speak } from '@/lib/speech'

export function SpeakButton({ text, size = 16, className = '' }: { text: string; size?: number; className?: string }) {
  if (!canSpeak) return null
  return (
    <button
      type="button"
      className={`rounded-lg p-1.5 text-slate-400 transition hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-brand-500/15 ${className}`}
      onClick={(e) => {
        e.stopPropagation()
        speak(text)
      }}
      title="Talaffuzni eshitish"
      aria-label={`${text} — talaffuz`}
    >
      <Volume2 size={size} />
    </button>
  )
}
