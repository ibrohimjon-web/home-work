import { serverTimestamp, setDoc } from 'firebase/firestore'
import { createCollectionStore } from '@/lib/collectionStore'
import { userDoc } from './db'

/**
 * "Davom ettirish" uchun: oxirgi ochilgan audio / video / unit / reading.
 * users/me/recent/<kind> — har turdan bittasi saqlanadi.
 */
export type RecentKind = 'listening' | 'video' | 'murphy' | 'reading' | 'destination'

export interface RecentItem {
  id: RecentKind
  title: string
  subtitle?: string
  url: string
  position?: number
  duration?: number
  updatedAt: number
}

export const useRecent = createCollectionStore<RecentItem>('recent', (id, d) => ({
  id: id as RecentKind,
  title: d.title ?? '',
  subtitle: d.subtitle,
  url: d.url ?? '/',
  position: d.position,
  duration: d.duration,
  updatedAt: d.updatedAt?.toMillis?.() ?? d.clientTime ?? 0,
}))

export async function setRecent(kind: RecentKind, data: Omit<RecentItem, 'id' | 'updatedAt'>) {
  const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined))
  await setDoc(userDoc('recent', kind), { ...clean, updatedAt: serverTimestamp(), clientTime: Date.now() })
}
