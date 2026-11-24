/**
 * Misol gapda bosh so'zni (yoki uning shaklini) topish.
 * "Carry on" → "carried on", "Act" → "acting", "In the middle (of)" → "In the middle of",
 * "give up" → "give it up" (orasida 1–2 so'z bo'lishi mumkin), "catch" → "caught".
 */

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Eng ko'p uchraydigan noto'g'ri fe'llar (o'tgan zamon / III shakl) */
const IRREGULAR: Record<string, string[]> = {
  be: ['was', 'were', 'been', 'is', 'are', 'am'], begin: ['began', 'begun'], break: ['broke', 'broken'], bring: ['brought'],
  build: ['built'], buy: ['bought'], catch: ['caught'], choose: ['chose', 'chosen'], come: ['came'], cut: ['cut'],
  do: ['did', 'done', 'does'], draw: ['drew', 'drawn'], drink: ['drank', 'drunk'], drive: ['drove', 'driven'], eat: ['ate', 'eaten'],
  fall: ['fell', 'fallen'], feel: ['felt'], fight: ['fought'], find: ['found'], fly: ['flew', 'flown'], forget: ['forgot', 'forgotten'],
  get: ['got', 'gotten'], give: ['gave', 'given'], go: ['went', 'gone', 'goes'], grow: ['grew', 'grown'], hang: ['hung'], have: ['had', 'has'],
  hear: ['heard'], hide: ['hid', 'hidden'], hit: ['hit'], hold: ['held'], keep: ['kept'], know: ['knew', 'known'], lead: ['led'],
  leave: ['left'], lend: ['lent'], let: ['let'], lose: ['lost'], make: ['made'], meet: ['met'], pay: ['paid'], put: ['put'],
  ride: ['rode', 'ridden'], ring: ['rang', 'rung'], rise: ['rose', 'risen'], run: ['ran'], say: ['said'], see: ['saw', 'seen'],
  sell: ['sold'], send: ['sent'], set: ['set'], shoot: ['shot'], show: ['shown'], sing: ['sang', 'sung'], sit: ['sat'], sleep: ['slept'],
  speak: ['spoke', 'spoken'], spend: ['spent'], stand: ['stood'], steal: ['stole', 'stolen'], swim: ['swam', 'swum'], take: ['took', 'taken'],
  teach: ['taught'], tell: ['told'], think: ['thought'], throw: ['threw', 'thrown'], wake: ['woke', 'woken'], wear: ['wore', 'worn'],
  win: ['won'], write: ['wrote', 'written'],
}

/** Bitta so'z uchun shakllarni qamraydigan naqsh */
function tokenPattern(t: string): string {
  if (t.includes('/'))
    return `(?:${t
      .split('/')
      .filter(Boolean)
      .map(tokenPattern)
      .join('|')})`
  const w = t.toLowerCase()
  const irr = IRREGULAR[w]
  if (irr) return `(?:${[`${esc(w)}\\w*`, ...irr.map(esc)].join('|')})`
  // criticise / criticize
  if (/is(e|es|ed|ing)?$/.test(w) && w.length > 5) return `${esc(w.replace(/is(e|es|ed|ing)?$/, ''))}i[sz]\\w*`
  if (w.length <= 3) return `${esc(w)}\\w{0,3}`
  // carry→carri(ed), make→mak(ing), stop→stop(ped)
  let stem = w
  if (/[^aeiou]y$/.test(w)) stem = w.slice(0, -1)
  else if (/e$/.test(w)) stem = w.slice(0, -1)
  return `${esc(stem)}\\w*`
}

function cleanHeadword(word: string): string[] {
  return word
    .replace(/\([^)]*\)/g, ' ') // (of), (for)
    .replace(/\b(sb|sth|somebody|something|one's|someone)\b/gi, ' ')
    .replace(/\.{2,}|…/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/[^\p{L}'/-]/gu, '').replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
}

export function findWord(word: string, sentence: string): [number, number] | null {
  if (!word || !sentence) return null
  const tokens = cleanHeadword(word)
  if (!tokens.length) return null

  const tries: RegExp[] = []
  // 1) To'liq ibora, orasida 0–4 so'z bo'lishi mumkin (give it up, took a large book down)
  tries.push(new RegExp(`\\b${tokens.map(tokenPattern).join(`(?:\\s+[\\w'’€$]+){0,4}?\\s+`)}`, 'iu'))
  // 2) Faqat birinchi muhim so'z
  const main = tokens.find((t) => t.length > 3) ?? tokens[0]
  tries.push(new RegExp(`\\b${tokenPattern(main)}`, 'iu'))
  // 3) Har qanday so'z (masalan "By credit card/cheque" → "cheque")
  for (const t of tokens) if (t !== main) tries.push(new RegExp(`\\b${tokenPattern(t)}`, 'iu'))

  for (const re of tries) {
    const m = re.exec(sentence)
    if (m) return [m.index, m.index + m[0].length]
  }
  return null
}

/** Gapni [oldin, so'z, keyin] bo'laklariga ajratish */
export function splitByWord(word: string, sentence: string): [string, string, string] | null {
  const r = findWord(word, sentence)
  if (!r) return null
  return [sentence.slice(0, r[0]), sentence.slice(r[0], r[1]), sentence.slice(r[1])]
}

/** Bo'sh joy to'ldirish uchun: so'z o'rniga ___ */
export function blankOut(word: string, sentence: string): { text: string; answer: string } | null {
  const parts = splitByWord(word, sentence)
  if (!parts) return null
  return { text: `${parts[0]}_____${parts[2]}`, answer: parts[1] }
}
