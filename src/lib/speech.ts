/** Web Speech API — inglizcha talaffuz */
let voice: SpeechSynthesisVoice | null = null

function pickVoice() {
  const voices = speechSynthesis.getVoices()
  voice =
    voices.find((v) => v.lang === 'en-GB' && /google|natural|online/i.test(v.name)) ??
    voices.find((v) => v.lang === 'en-US' && /google|natural|online/i.test(v.name)) ??
    voices.find((v) => v.lang.startsWith('en-GB')) ??
    voices.find((v) => v.lang.startsWith('en')) ??
    null
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  pickVoice()
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice)
}

export const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window

export function speak(text: string, rate = 0.95) {
  if (!canSpeak || !text.trim()) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = voice?.lang ?? 'en-GB'
  if (voice) u.voice = voice
  u.rate = rate
  speechSynthesis.speak(u)
}
