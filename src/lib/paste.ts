/**
 * Word / Excel / Google Sheets'dan nusxalangan jadvalni qatorlar va ustunlarga ajratish.
 */

export type ColumnRole = 'word' | 'wordTranslation' | 'definition' | 'definitionTranslation' | 'skip'

export const ROLE_LABELS: Record<ColumnRole, string> = {
  word: "So'z",
  wordTranslation: "So'z tarjimasi",
  definition: 'Definition',
  definitionTranslation: 'Definition tarjimasi',
  skip: '— o‘tkazib yuborish —',
}

const clean = (s: string) =>
  s
    .replace(/ /g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, ' ')
    .trim()

/** HTML jadval (Word, Google Docs/Sheets) → katakchalar */
function parseHtmlTable(html: string): string[][] | null {
  if (!/<table[\s>]/i.test(html)) return null
  const dom = new DOMParser().parseFromString(html, 'text/html')
  const rows: string[][] = []
  dom.querySelectorAll('tr').forEach((tr) => {
    const cells: string[] = []
    tr.querySelectorAll('td, th').forEach((td) => {
      // <br> va <p> ni probelga aylantiramiz
      td.querySelectorAll('br').forEach((br) => br.replaceWith(' '))
      td.querySelectorAll('p, div, li').forEach((p) => p.append(' '))
      const span = Number((td as HTMLTableCellElement).colSpan) || 1
      cells.push(clean(td.textContent ?? ''))
      for (let i = 1; i < span; i++) cells.push('')
    })
    rows.push(cells)
  })
  return rows
}

/** Tab bilan ajratilgan matn (Excel/Sheets). Qo'shtirnoq ichidagi yangi qatorlarni ham tushunadi. */
function parseTsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"' && cell === '') quoted = true
    else if (c === '\t') {
      row.push(clean(cell))
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(clean(cell))
      rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  if (cell || row.length) {
    row.push(clean(cell))
    rows.push(row)
  }
  return rows
}

/** Tab yo'q oddiy matn: "word - definition" yoki "word: definition" */
function parsePlain(text: string): string[][] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^(.+?)\s+[-–—]\s+(.+)$/) ?? l.match(/^([^:]{1,60}):\s+(.+)$/)
      return m ? [clean(m[1]), clean(m[2])] : [clean(l)]
    })
}

const HEADER_HINTS: Array<[ColumnRole, RegExp]> = [
  ['definitionTranslation', /(definition|ta'?rif|meaning|izoh).*(tarjima|translation|uz)|(tarjima|translation).*(definition|ta'?rif)/i],
  ['wordTranslation', /(so'?z|word).*(tarjima|translation)|^(tarjima|translation|uzbek|o'zbekcha|uz)$/i],
  ['definition', /definition|ta'?rif|meaning|izoh|explanation/i],
  ['word', /^(so'?z|word|words|vocabulary|term|english|inglizcha|lug'at)/i],
]

function roleFromHeader(h: string): ColumnRole | null {
  const s = h.toLowerCase().replace(/[‘’ʻʼ]/g, "'").trim()
  if (/^(№|#|n|no\.?|t\/r|raqam)$/.test(s)) return 'skip'
  for (const [role, re] of HEADER_HINTS) if (re.test(s)) return role
  return null
}

export interface ParsedTable {
  rows: string[][]
  roles: ColumnRole[]
  headerSkipped: boolean
}

export function defaultRoles(cols: number): ColumnRole[] {
  if (cols <= 1) return ['word']
  if (cols === 2) return ['word', 'definition']
  if (cols === 3) return ['word', 'wordTranslation', 'definition']
  return ['word', 'wordTranslation', 'definition', 'definitionTranslation', ...Array(cols - 4).fill('skip')]
}

export function parseClipboard(html: string, text: string): ParsedTable {
  let rows = (html && parseHtmlTable(html)) || (text.includes('\t') ? parseTsv(text) : parsePlain(text))
  rows = rows.filter((r) => r.some((c) => c))

  // Ustunlar sonini tenglashtirish va butunlay bo'sh ustunlarni olib tashlash
  const width = Math.max(0, ...rows.map((r) => r.length))
  rows = rows.map((r) => [...r, ...Array(width - r.length).fill('')])
  const keep = Array.from({ length: width }, (_, c) => rows.some((r) => r[c]))
  rows = rows.map((r) => r.filter((_, c) => keep[c]))

  // Tartib raqami ustunini (1, 2., 3) …) olib tashlash
  if (rows.length && rows[0].length > 1) {
    const dataRows = rows.slice(1)
    if (dataRows.length && dataRows.every((r) => /^\d{1,4}[.)]?$/.test(r[0]) || !r[0])) rows = rows.map((r) => r.slice(1))
  }

  // Sarlavha qatorini aniqlash
  let headerSkipped = false
  let roles = defaultRoles(rows[0]?.length ?? 0)
  if (rows.length) {
    const hdr = rows[0].map(roleFromHeader)
    if (hdr.filter((r) => r && r !== 'skip').length >= 1 && hdr.some((r) => r === 'word' || r === 'definition')) {
      headerSkipped = true
      rows = rows.slice(1)
      const used = new Set<ColumnRole>()
      roles = hdr.map((r, i) => {
        const role = r && !used.has(r) ? r : (defaultRoles(hdr.length)[i] ?? 'skip')
        if (role !== 'skip' && used.has(role)) return 'skip'
        used.add(role)
        return role
      })
    }
  }
  return { rows, roles, headerSkipped }
}
