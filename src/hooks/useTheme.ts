import { useSyncExternalStore } from 'react'

export type ThemeMode = 'light' | 'dark' | 'system'

const mq = matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

function read(): ThemeMode {
  try {
    const t = localStorage.getItem('theme')
    return t === 'light' || t === 'dark' ? t : 'system'
  } catch {
    return 'system'
  }
}

let mode: ThemeMode = read()

function apply() {
  const dark = mode === 'dark' || (mode === 'system' && mq.matches)
  document.documentElement.classList.toggle('dark', dark)
}
mq.addEventListener('change', apply)

export function setTheme(next: ThemeMode) {
  mode = next
  try {
    if (next === 'system') localStorage.removeItem('theme')
    else localStorage.setItem('theme', next)
  } catch {
    /* private mode — faqat shu sessiya uchun */
  }
  apply()
  listeners.forEach((l) => l())
}

/** Bitta umumiy holat: menyudagi va sarlavhadagi tugmalar bir xil ko'rsatadi */
export function useTheme() {
  const current = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => mode,
  )
  const cycle = () => setTheme(current === 'light' ? 'dark' : current === 'dark' ? 'system' : 'light')
  return { mode: current, setMode: setTheme, cycle }
}
