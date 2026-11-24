import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { onAuthStateChanged, signInAnonymously } from 'firebase/auth'
import { firebaseAuth, isFirebaseConfigured } from '@/lib/firebase'
import { seedIfNeeded } from '@/services/seed'
import { lessonsFromPlan, subscribeLessons } from '@/services/lessons'
import type { Lesson } from '@/types'

export type AppStatus = 'loading' | 'seeding' | 'ready' | 'offline-demo' | 'error'

interface AppState {
  status: AppStatus
  error: string | null
  seedProgress: [number, number] | null
  lessons: Lesson[]
}

const Ctx = createContext<AppState | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AppStatus>(isFirebaseConfigured ? 'loading' : 'offline-demo')
  const [error, setError] = useState<string | null>(null)
  const [seedProgress, setSeedProgress] = useState<[number, number] | null>(null)
  const [lessons, setLessons] = useState<Lesson[]>([])
  const [authed, setAuthed] = useState(false)

  // 1) Jimgina anonim kirish — foydalanuvchi hech narsa kiritmaydi
  useEffect(() => {
    if (!isFirebaseConfigured) return
    const auth = firebaseAuth()
    return onAuthStateChanged(auth, async (user) => {
      if (user) {
        setAuthed(true)
        return
      }
      try {
        await signInAnonymously(auth)
      } catch (e) {
        setStatus('error')
        setError(
          'Anonim kirish ishlamadi (lessonlar hozircha rejadan ko‘rsatilmoqda). Firebase Console → Authentication → Sign-in method → Anonymous yoqilganini tekshiring. ' +
            (e instanceof Error ? e.message : ''),
        )
      }
    })
  }, [])

  // 2) Bir martalik seed
  useEffect(() => {
    if (!authed) return
    let cancelled = false
    void (async () => {
      try {
        setStatus('seeding')
        await seedIfNeeded((d, t) => {
          if (!cancelled) setSeedProgress([d, t])
        })
        if (!cancelled) setStatus('ready')
      } catch (e) {
        if (cancelled) return
        setStatus('error')
        setError("Ma'lumotlarni yuklashda xato: " + (e instanceof Error ? e.message : String(e)))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [authed])

  // 3) Lessonlar (real vaqtda). Ulanib bo'lmasa — hech bo'lmasa rejadan ko'rsatamiz
  useEffect(() => {
    if (status === 'error') {
      setLessons((cur) => (cur.length ? cur : lessonsFromPlan()))
      return
    }
    if (status !== 'ready' && status !== 'offline-demo') return
    return subscribeLessons(setLessons, (e) => setError(e.message))
  }, [status])

  return <Ctx.Provider value={{ status, error, seedProgress, lessons }}>{children}</Ctx.Provider>
}

export function useApp() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp must be used inside AppProvider')
  return v
}
