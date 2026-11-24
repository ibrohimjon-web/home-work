import { Fragment, type ReactNode } from 'react'

/**
 * Kichik Markdown ko'rsatuvchi (kutubxonasiz): # sarlavha, - ro'yxat, 1. ro'yxat, | jadval |, > iqtibos,
 * **qalin**, *kursiv*, `kod`. Murphy tushuntirishlari va AI izohlari uchun yetarli.
 */

function inline(text: string, key = 0): ReactNode {
  const out: ReactNode[] = []
  const re = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`|~~[^~]+~~)/g
  let last = 0
  let i = 0
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push(<Fragment key={`${key}-${i++}`}>{text.slice(last, m.index)}</Fragment>)
    const s = m[0]
    if (s.startsWith('**')) out.push(<strong key={`${key}-${i++}`}>{inline(s.slice(2, -2), i)}</strong>)
    else if (s.startsWith('`')) out.push(<code key={`${key}-${i++}`} className="rounded bg-slate-100 px-1 py-0.5 text-[0.9em] dark:bg-slate-800">{s.slice(1, -1)}</code>)
    else if (s.startsWith('~~')) out.push(<del key={`${key}-${i++}`}>{s.slice(2, -2)}</del>)
    else out.push(<em key={`${key}-${i++}`}>{inline(s.slice(1, -1), i)}</em>)
    last = m.index! + s.length
  }
  if (last < text.length) out.push(<Fragment key={`${key}-${i++}`}>{text.slice(last)}</Fragment>)
  return out
}

const isTableRow = (l: string) => /^\s*\|.*\|\s*$/.test(l)
const isSep = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l)
const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())

export function Markdown({ text, className = '' }: { text: string; className?: string }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const blocks: ReactNode[] = []
  let i = 0
  let k = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      i++
      continue
    }
    // Jadval
    if (isTableRow(line)) {
      const rows: string[][] = []
      let header: string[] | null = null
      while (i < lines.length && isTableRow(lines[i])) {
        if (isSep(lines[i])) {
          header = rows.pop() ?? null
        } else rows.push(cells(lines[i]))
        i++
      }
      const hasHeader = header && header.some((c) => c)
      blocks.push(
        <div key={k++} className="my-3 overflow-x-auto">
          <table className="min-w-full border-collapse text-sm">
            {hasHeader && (
              <thead>
                <tr>
                  {header!.map((c, j) => (
                    <th key={j} className="border border-slate-200 bg-slate-50 px-3 py-1.5 text-left font-semibold dark:border-slate-700 dark:bg-slate-800">
                      {inline(c, j)}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((c, j) => (
                    <td key={j} className="border border-slate-200 px-3 py-1.5 align-top dark:border-slate-700">
                      {inline(c, j)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      )
      continue
    }
    // Sarlavha
    const h = line.match(/^(#{1,4})\s+(.*)$/)
    if (h) {
      const lvl = h[1].length
      const cls = lvl <= 2 ? 'mt-4 text-lg font-bold' : 'mt-3 font-semibold'
      blocks.push(
        <p key={k++} className={cls}>
          {inline(h[2])}
        </p>,
      )
      i++
      continue
    }
    // Ro'yxat
    if (/^\s*([-*•]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]/.test(line)
      const items: string[] = []
      while (i < lines.length && (/^\s*([-*•]|\d+[.)])\s+/.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
        if (/^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) items.push(lines[i].replace(/^\s*([-*•]|\d+[.)])\s+/, ''))
        else items[items.length - 1] += '\n' + lines[i].trim()
        i++
      }
      const L = ordered ? 'ol' : 'ul'
      blocks.push(
        <L key={k++} className={`my-2 space-y-1 pl-5 ${ordered ? 'list-decimal' : 'list-disc marker:text-brand-400'}`}>
          {items.map((it, j) => (
            <li key={j}>
              {it.split('\n').map((p, q) => (
                <Fragment key={q}>
                  {q > 0 && <br />}
                  {inline(p, q)}
                </Fragment>
              ))}
            </li>
          ))}
        </L>,
      )
      continue
    }
    // Iqtibos
    if (/^\s*>/.test(line)) {
      const q: string[] = []
      while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ''))
      blocks.push(
        <blockquote key={k++} className="my-2 border-l-4 border-amber-400 bg-amber-50/50 px-3 py-1.5 dark:bg-amber-500/10">
          {q.map((x, j) => (
            <p key={j}>{inline(x, j)}</p>
          ))}
        </blockquote>,
      )
      continue
    }
    // Paragraf
    const para: string[] = []
    while (i < lines.length && lines[i].trim() && !isTableRow(lines[i]) && !/^(#{1,4})\s/.test(lines[i]) && !/^\s*([-*•]|\d+[.)])\s+/.test(lines[i]) && !/^\s*>/.test(lines[i]))
      para.push(lines[i++])
    blocks.push(
      <p key={k++} className="my-2">
        {para.map((p, j) => (
          <Fragment key={j}>
            {j > 0 && <br />}
            {inline(p, j)}
          </Fragment>
        ))}
      </p>,
    )
  }
  return <div className={`leading-relaxed ${className}`}>{blocks}</div>
}
