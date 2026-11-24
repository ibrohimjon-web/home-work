import { getAI, getGenerativeModel, GoogleAIBackend, AIError, type Schema, type Part } from 'firebase/ai'
import { firebaseApp } from '@/lib/firebase'

const MODEL = import.meta.env.VITE_GEMINI_MODEL || 'gemini-2.5-flash'

let ai: ReturnType<typeof getAI> | null = null
function getAi() {
  if (!ai) ai = getAI(firebaseApp(), { backend: new GoogleAIBackend() })
  return ai
}

/** Foydalanuvchiga ko'rsatiladigan tushunarli xato */
export class AiUserError extends Error {}

function humanize(err: unknown): AiUserError {
  if (err instanceof AiUserError) return err
  const msg = err instanceof Error ? err.message : String(err)
  if (err instanceof AIError) {
    if (/quota|429|RESOURCE_EXHAUSTED/i.test(msg))
      return new AiUserError("AI so'rovlar limiti tugadi. Birozdan keyin qayta urinib ko'ring.")
    if (/permission denied on the service|API_NOT_ENABLED|SERVICE_DISABLED|has not been used/i.test(msg))
      return new AiUserError(
        "AI hali yoqilmagan. Firebase Console → AI services → AI Logic → Get started → Gemini Developer API ni yoqing.",
      )
    if (/app.?check|attestation/i.test(msg))
      return new AiUserError("App Check tekshiruvidan o'tmadi. README'dagi App Check bo'limini tekshiring.")
    if (/SAFETY|blocked/i.test(msg)) return new AiUserError("AI bu so'rovga javob bermadi (xavfsizlik filtri).")
  }
  if (/network|fetch|offline/i.test(msg)) return new AiUserError("Internet aloqasi yo'q. Ulanishni tekshiring.")
  return new AiUserError(`AI xatosi: ${msg}`)
}

/**
 * Structured output: AI javobini JSON sxema bo'yicha so'raydi va parse qiladi.
 */
export async function generateJson<T>(opts: {
  schema: Schema
  prompt: string | Array<string | Part>
  system?: string
  temperature?: number
}): Promise<T> {
  try {
    const model = getGenerativeModel(getAi(), {
      model: MODEL,
      systemInstruction: opts.system,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: opts.schema,
        temperature: opts.temperature ?? 0.4,
      },
    })
    const parts = Array.isArray(opts.prompt) ? opts.prompt : [opts.prompt]
    const res = await model.generateContent(parts)
    const text = res.response.text()
    try {
      return JSON.parse(text) as T
    } catch {
      throw new AiUserError("AI javobi noto'g'ri formatda keldi. \"Qayta yaratish\" ni bosing.")
    }
  } catch (e) {
    throw humanize(e)
  }
}

/** Fayl/rasmni AI'ga yuborish uchun inline qism */
export async function fileToPart(file: Blob): Promise<Part> {
  const buf = await file.arrayBuffer()
  let bin = ''
  const bytes = new Uint8Array(buf)
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return { type: 'inlineData', inlineData: { data: btoa(bin), mimeType: file.type || 'application/octet-stream' } }
}
