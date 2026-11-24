import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore'
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check'

const env = import.meta.env

const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}

/** .env to'ldirilganmi */
export const isFirebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId)

let app: FirebaseApp | null = null
let auth: Auth | null = null
let db: Firestore | null = null

if (isFirebaseConfigured) {
  app = initializeApp(config)

  const siteKey = env.VITE_FIREBASE_APPCHECK_SITE_KEY
  if (siteKey) {
    const debug = env.VITE_FIREBASE_APPCHECK_DEBUG?.trim()
    if (import.meta.env.DEV && debug) {
      // "true" — token konsolda chiqadi; UUID — doimiy token.
      // Ikkalasi ham Firebase Console → App Check → Manage debug tokens ga qo'shiladi.
      self.FIREBASE_APPCHECK_DEBUG_TOKEN = debug === 'true' ? true : debug
    }
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(siteKey),
      isTokenAutoRefreshEnabled: true,
    })
  }

  auth = getAuth(app)
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  })
}

export function firebaseApp(): FirebaseApp {
  if (!app) throw new Error('Firebase sozlanmagan (.env faylini to\'ldiring)')
  return app
}
export function firebaseAuth(): Auth {
  if (!auth) throw new Error('Firebase sozlanmagan')
  return auth
}
export function firestore(): Firestore {
  if (!db) throw new Error('Firebase sozlanmagan')
  return db
}
