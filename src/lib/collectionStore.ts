import { useSyncExternalStore } from 'react'
import { onSnapshot, type DocumentData } from 'firebase/firestore'
import { isFirebaseConfigured } from './firebase'
import { userCol } from '@/services/db'

interface State<T> {
  items: T[]
  loading: boolean
  error: string | null
}

/**
 * users/me/<name> kolleksiyasiga bitta umumiy real-time obuna.
 * Bir nechta komponent ishlatsa ham Firestore'ga bitta ulanish bo'ladi.
 */
export function createCollectionStore<T extends { id: string }>(name: string, map?: (id: string, d: DocumentData) => T) {
  let state: State<T> = { items: [], loading: isFirebaseConfigured, error: null }
  const listeners = new Set<() => void>()
  let unsub: (() => void) | null = null
  let stopTimer: ReturnType<typeof setTimeout> | null = null

  const emit = () => listeners.forEach((l) => l())

  function start() {
    if (unsub || !isFirebaseConfigured) return
    // Yangi qurilmada birinchi javob bo'sh lokal keshdan keladi — uni "ma'lumot yo'q" deb qabul qilmaymiz:
    // serverdan javob kelguncha "yuklanmoqda" holati saqlanadi (telefonda sekin internetda ham).
    // Internet yo'q bo'lsa — 3 soniyadan keyin keshdagi (bo'sh) holat ko'rsatiladi.
    let settled = false
    const settleTimer = setTimeout(
      () => {
        if (settled) return
        settled = true
        state = { ...state, loading: false }
        emit()
      },
      typeof navigator !== 'undefined' && navigator.onLine === false ? 3000 : 45000,
    )
    unsub = onSnapshot(
      userCol(name),
      { includeMetadataChanges: true },
      (snap) => {
        const emptyFromCache = snap.metadata.fromCache && snap.empty
        if (!settled && !emptyFromCache) {
          settled = true
          clearTimeout(settleTimer)
        }
        state = {
          items: snap.docs.map((d) => (map ? map(d.id, d.data()) : ({ id: d.id, ...d.data() } as T))),
          loading: !settled,
          error: null,
        }
        emit()
      },
      (e) => {
        state = { ...state, loading: false, error: e.message }
        emit()
      },
    )
  }

  function subscribe(l: () => void) {
    listeners.add(l)
    if (stopTimer) clearTimeout(stopTimer)
    start()
    return () => {
      listeners.delete(l)
      if (!listeners.size)
        stopTimer = setTimeout(() => {
          unsub?.()
          unsub = null
        }, 30_000)
    }
  }

  return function useStore(): State<T> {
    return useSyncExternalStore(subscribe, () => state)
  }
}
