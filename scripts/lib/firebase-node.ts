/**
 * Node.js skriptlari uchun Firebase: .env dan sozlama, App Check (debug token), anonim kirish, Firestore, AI Logic.
 * Debug token — .env dagi VITE_FIREBASE_APPCHECK_DEBUG (Firebase Console → App Check → Manage debug tokens da ro'yxatdan o'tgan bo'lishi kerak).
 */
import { readFileSync } from 'node:fs'
import { initializeApp } from 'firebase/app'
import { CustomProvider, initializeAppCheck } from 'firebase/app-check'
import { getAuth, signInAnonymously } from 'firebase/auth'
import { initializeFirestore, memoryLocalCache } from 'firebase/firestore'
import { getAI, getGenerativeModel, GoogleAIBackend, type Schema, type Part } from 'firebase/ai'

export function loadEnv(path = '.env'): Record<string, string> {
  const env: Record<string, string> = {}
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
  return env
}

const env = loadEnv()
const debugToken = env.VITE_FIREBASE_APPCHECK_DEBUG
if (!debugToken || debugToken === 'true') throw new Error(".env da VITE_FIREBASE_APPCHECK_DEBUG ga ro'yxatdan o'tgan UUID debug token yozing")
;(globalThis as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: string }).FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken
;(globalThis as unknown as { self: unknown }).self ??= globalThis

export const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
})

// Debug rejimida provider ishlatilmaydi — token debug token orqali almashtiriladi
initializeAppCheck(app, {
  provider: new CustomProvider({ getToken: () => Promise.reject(new Error('debug mode only')) }),
  isTokenAutoRefreshEnabled: false,
})

export const db = initializeFirestore(app, { localCache: memoryLocalCache() })

export async function signIn() {
  const auth = getAuth(app)
  if (!auth.currentUser) await signInAnonymously(auth)
  return auth.currentUser!
}

const ai = getAI(app, { backend: new GoogleAIBackend() })
export const SMART = env.VITE_GEMINI_MODEL || 'gemini-3.5-flash'
export const FAST = env.VITE_GEMINI_FAST_MODEL || 'gemini-flash-lite-latest'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** JSON sxemali so'rov; band/limit bo'lsa kutib qayta urinadi, keyin ikkinchi modelga o'tadi */
export async function aiJson<T>(opts: {
  schema: Schema
  parts: Array<string | Part>
  system?: string
  model?: string
  temperature?: number
  maxOutputTokens?: number
}): Promise<{ data: T; model: string }> {
  const models = [...new Set([opts.model ?? SMART, opts.model === FAST ? SMART : FAST])]
  let last: unknown
  for (const name of models) {
    const m = getGenerativeModel(
      ai,
      {
        model: name,
        systemInstruction: opts.system,
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: opts.schema,
          temperature: opts.temperature ?? 0.2,
          ...(opts.maxOutputTokens ? { maxOutputTokens: opts.maxOutputTokens } : {}),
        },
      },
      { timeout: 300_000 },
    )
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const res = await m.generateContent(opts.parts)
        return { data: JSON.parse(res.response.text()) as T, model: name }
      } catch (e) {
        last = e
        const msg = e instanceof Error ? e.message : String(e)
        if (/\[429|RESOURCE_EXHAUSTED|quota/i.test(msg) && attempt < 4) {
          await sleep(15_000 * (attempt + 1))
          continue
        }
        if (/\[(500|503)|high demand|overloaded|UNAVAILABLE|JSON/i.test(msg) && attempt < 2) {
          await sleep(5000)
          continue
        }
        break
      }
    }
  }
  throw last
}

export function imagePart(png: Buffer, mimeType = 'image/png'): Part {
  return { type: 'inlineData', inlineData: { data: png.toString('base64'), mimeType } } as Part
}
