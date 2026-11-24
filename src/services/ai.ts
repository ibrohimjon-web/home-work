import { getAI, getGenerativeModel, GoogleAIBackend, AIError, type Schema, type Part } from 'firebase/ai'
import { firebaseApp } from '@/lib/firebase'

/**
 * Ikki daraja:
 *  - smart: OCR, audio transkripsiya, Murphy, taqdimot (sifat muhim) — VITE_GEMINI_MODEL
 *  - fast:  tarjima, test gaplari (tezlik muhim) — VITE_GEMINI_FAST_MODEL
 * Biri band yoki mavjud bo'lmasa, ikkinchisiga o'tiladi.
 */
const SMART = import.meta.env.VITE_GEMINI_MODEL || 'gemini-3.5-flash'
const FAST = import.meta.env.VITE_GEMINI_FAST_MODEL || 'gemini-flash-lite-latest'
export type AiTier = 'smart' | 'fast'
const modelsFor = (tier: AiTier) => [...new Set(tier === 'fast' ? [FAST, SMART] : [SMART, FAST])]

/** Bitta so'rov uchun vaqt chegarasi (ms). Rasm/audio bilan katta so'rovlar uzoqroq. */
const TIMEOUT = 120_000

let ai: ReturnType<typeof getAI> | null = null
function getAi() {
  if (!ai) ai = getAI(firebaseApp(), { backend: new GoogleAIBackend() })
  return ai
}

/** Foydalanuvchiga ko'rsatiladigan tushunarli xato */
export class AiUserError extends Error {}

const isBusy = (m: string) => /\[(500|503)|high demand|overloaded|UNAVAILABLE|timed? ?out|aborted/i.test(m)
const isRateLimit = (m: string) => /\[429|RESOURCE_EXHAUSTED|rate.?limit|exceeded your current quota|too many requests/i.test(m)
const isMissingModel = (m: string) => /no longer available|not found for API|\[404/i.test(m)

function humanize(err: unknown): AiUserError {
  if (err instanceof AiUserError) return err
  const msg = err instanceof Error ? err.message : String(err)
  if (err instanceof AIError) {
    if (/quota|429|RESOURCE_EXHAUSTED/i.test(msg))
      return new AiUserError("AI so'rovlar limiti tugadi. Birozdan keyin qayta urinib ko'ring.")
    if (/permission denied on the service|API_NOT_ENABLED|SERVICE_DISABLED|has not been used/i.test(msg))
      return new AiUserError(
        'AI hali yoqilmagan. Firebase Console → AI services → AI Logic → Get started → Gemini Developer API ni yoqing.',
      )
    if (/app.?check|attestation/i.test(msg))
      return new AiUserError("App Check tekshiruvidan o'tmadi. README'dagi App Check bo'limini tekshiring.")
    if (isMissingModel(msg))
      return new AiUserError(`AI modeli (${SMART}, ${FAST}) mavjud emas. .env dagi VITE_GEMINI_MODEL ni yangi modelga almashtiring.`)
    if (isBusy(msg)) return new AiUserError("AI serveri hozir band. Bir-ikki daqiqadan keyin qayta urinib ko'ring.")
    if (/SAFETY|blocked/i.test(msg)) return new AiUserError('AI bu so\'rovga javob bermadi (xavfsizlik filtri).')
  }
  if (!navigator.onLine || /Failed to fetch|NetworkError|network error/i.test(msg))
    return new AiUserError("Internet aloqasi yo'q. Ulanishni tekshiring.")
  return new AiUserError(`AI xatosi: ${msg}`)
}

/**
 * Structured output: AI javobini JSON sxema bo'yicha so'raydi va parse qiladi.
 * Model band bo'lsa bir marta qayta urinadi, keyin ikkinchi darajadagi modelga o'tadi.
 */
export async function generateJson<T>(opts: {
  schema: Schema
  prompt: string | Array<string | Part>
  system?: string
  temperature?: number
  /** default: smart */
  tier?: AiTier
  /** So'rov vaqt chegarasi (ms), default 120 s */
  timeoutMs?: number
  /** Javob uzunligi chegarasi (tokenlar) — model "aylanib qolsa" to'xtatadi */
  maxOutputTokens?: number
}): Promise<T> {
  const parts = Array.isArray(opts.prompt) ? opts.prompt : [opts.prompt]
  let lastErr: unknown
  for (const name of modelsFor(opts.tier ?? 'smart')) {
    const model = getGenerativeModel(
      getAi(),
      {
        model: name,
        systemInstruction: opts.system,
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: opts.schema,
          temperature: opts.temperature ?? 0.4,
          ...(opts.maxOutputTokens ? { maxOutputTokens: opts.maxOutputTokens } : {}),
        },
      },
      { timeout: opts.timeoutMs ?? TIMEOUT },
    )
    let rateRetries = 0
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await model.generateContent(parts)
        const text = res.response.text()
        try {
          return JSON.parse(text) as T
        } catch {
          throw new AiUserError("AI javobi noto'g'ri formatda keldi. \"Qayta yaratish\" ni bosing.")
        }
      } catch (e) {
        lastErr = e
        const m = e instanceof Error ? e.message : String(e)
        // Daqiqalik so'rov limiti (bepul reja) — biroz kutib, shu modelning o'zida qayta urinamiz
        if (isRateLimit(m) && rateRetries < 3) {
          rateRetries++
          attempt--
          await new Promise((r) => setTimeout(r, 6000 * rateRetries))
          continue
        }
        if (isBusy(m) && attempt === 0) {
          await new Promise((r) => setTimeout(r, 2500))
          continue
        }
        if (isBusy(m) || isMissingModel(m) || isRateLimit(m)) break // keyingi (zaxira) modelga o'tamiz
        throw humanize(e)
      }
    }
  }
  throw humanize(lastErr)
}

/** Fayl/rasmni AI'ga yuborish uchun inline qism */
export async function fileToPart(file: Blob): Promise<Part> {
  const buf = await file.arrayBuffer()
  let bin = ''
  const bytes = new Uint8Array(buf)
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return { type: 'inlineData', inlineData: { data: btoa(bin), mimeType: file.type || 'application/octet-stream' } }
}
