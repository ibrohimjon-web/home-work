import { Fragment, type ReactNode } from 'react'

/**
 * Juda oddiy markdown: **qalin** va *kursiv*. Har bir so'z bosiladigan bo'lishi uchun onWord beriladi.
 */
export function RichText({ text, onWord }: { text: string; onWord?: (word: string, sentence: string, el: HTMLElement) => void }) {
  const tokens: Array<{ t: string; b: boolean; i: boolean }> = []
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*)/g
  let last = 0
  for (const m of text.matchAll(re)) {
    if (m.index! > last) tokens.push({ t: text.slice(last, m.index), b: false, i: false })
    const s = m[0]
    if (s.startsWith('**')) tokens.push({ t: s.slice(2, -2), b: true, i: false })
    else tokens.push({ t: s.slice(1, -1), b: false, i: true })
    last = m.index! + s.length
  }
  if (last < text.length) tokens.push({ t: text.slice(last), b: false, i: false })

  const plain = text.replace(/\*+/g, '')
  const sentenceOf = (word: string) => plain.split(/(?<=[.!?])\s+/).find((s) => s.includes(word)) ?? plain

  const words = (t: string): ReactNode =>
    onWord
      ? t.split(/(\s+)/).map((w, k) => {
          const clean = w.replace(/^[^\p{L}]+|[^\p{L}'’-]+$/gu, '')
          if (!clean) return <Fragment key={k}>{w}</Fragment>
          const pre = w.slice(0, w.indexOf(clean))
          const post = w.slice(w.indexOf(clean) + clean.length)
          return (
            <Fragment key={k}>
              {pre}
              <span
                role="button"
                tabIndex={-1}
                className="cursor-pointer rounded decoration-brand-400 decoration-dotted underline-offset-4 hover:bg-brand-100 hover:underline dark:hover:bg-brand-500/20"
                onClick={(e) => onWord(clean, sentenceOf(clean), e.currentTarget)}
              >
                {clean}
              </span>
              {post}
            </Fragment>
          )
        })
      : t

  return (
    <>
      {tokens.map((tk, i) =>
        tk.b ? (
          <strong key={i}>{words(tk.t)}</strong>
        ) : tk.i ? (
          <em key={i}>{words(tk.t)}</em>
        ) : (
          <Fragment key={i}>{words(tk.t)}</Fragment>
        ),
      )}
    </>
  )
}
