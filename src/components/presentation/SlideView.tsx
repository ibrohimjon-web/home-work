import { Fragment } from 'react'
import type { Slide } from '@/services/presentations'

/** "**so'z**" → ajratilgan (foydalanuvchi so'zlari) */
export function Highlighted({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/).map((p, i) =>
        p.startsWith('**') && p.endsWith('**') ? (
          <mark key={i} className="rounded bg-amber-200/70 px-0.5 font-semibold text-inherit dark:bg-amber-400/30">
            {p.slice(2, -2)}
          </mark>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  )
}

/** Bitta slayd (16:9) — slayd-shou va ko'rib chiqish uchun */
export function SlideView({ slide, index, total, big = false }: { slide: Slide; index: number; total: number; big?: boolean }) {
  return (
    <div className={`relative flex aspect-video w-full flex-col overflow-hidden rounded-xl bg-white text-slate-800 shadow-lg ${big ? 'p-[5%]' : 'p-[6%]'}`}>
      <div className="absolute inset-x-0 top-0 h-[1.5%] bg-brand-600" />
      <h2 className={`font-bold text-indigo-950 ${big ? 'text-[clamp(1.5rem,4vw,3.5rem)]' : 'text-[clamp(0.9rem,2.4vw,1.6rem)]'} leading-tight`}>
        <Highlighted text={slide.title || '—'} />
      </h2>
      <ul className={`mt-[4%] flex-1 space-y-[2%] ${big ? 'text-[clamp(1rem,2.4vw,2rem)]' : 'text-[clamp(0.7rem,1.5vw,1rem)]'}`}>
        {slide.bullets.filter(Boolean).map((b, i) => (
          <li key={i} className="flex gap-[0.6em]">
            <span className="mt-[0.45em] size-[0.45em] shrink-0 rounded-full bg-brand-600" />
            <span>
              <Highlighted text={b} />
            </span>
          </li>
        ))}
      </ul>
      <span className="absolute right-[3%] bottom-[3%] text-[clamp(0.6rem,1vw,0.9rem)] text-slate-400">
        {index + 1} / {total}
      </span>
    </div>
  )
}
