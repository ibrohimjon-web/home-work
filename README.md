# HomeWork English

Ingliz tili uy vazifalarini (Level 4, 25 lesson) saqlash, takrorlash va mashq qilish uchun shaxsiy web ilova.

**Texnologiyalar:** React + Vite + TypeScript + Tailwind CSS v4, react-router, Firebase (Firestore, Storage, Anonymous Auth, AI Logic/Gemini, App Check, Hosting), PWA.

---

## Tez boshlash

```powershell
npm install
copy .env.example .env    # keyin .env ni to'ldiring (pastga qarang)
npm run dev               # http://localhost:5173
```

`.env` to'ldirilmagan bo'lsa ham ilova ochiladi — **namoyish rejimi**da (lessonlar `data/lesson-plan.json` dan, faqat ko'rish).

---

## Firebase loyihasini sozlash (qadamma-qadam)

### 1. Loyiha va Web app
1. <https://console.firebase.google.com> → **Add project** (Google Analytics shart emas).
2. Project Overview → **</> (Web)** → app nomi: `homework-web` → **Register app**.
3. Chiqqan `firebaseConfig` qiymatlarini `.env` ga ko'chiring:
   ```
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   ```
4. `.firebaserc` dagi `your-project-id` ni loyiha ID'si bilan almashtiring.

### 2. Anonymous Auth
**Build → Authentication → Get started → Sign-in method → Anonymous → Enable.**
Ilova ochilganda o'zi jimgina kiradi, hech narsa kiritish shart emas.

### 3. Firestore
**Build → Firestore Database → Create database** → joylashuv: `eur3` yoki `europe-west` → *production mode*.
Qoidalarni terminaldan joylang (5-bandga qarang) — `firestore.rules`:
`users/me/**` ga faqat `request.auth != null` bo'lsa ruxsat.

> Hamma ma'lumot bitta umumiy yo'lda (`users/me/...`) — telefon ham, kompyuter ham bir xil ma'lumotni ko'radi.

### 4. Fayllar: Storage yoki Firestore (Spark reja haqida)
2024-yil oktabridan beri **yangi Cloud Storage bucket faqat Blaze rejada** ochiladi (Blaze'da ham 5 GB gacha bepul, karta talab qilinadi).

| Variant | `.env` | Izoh |
|---|---|---|
| **Blaze** (tavsiya) | `VITE_FILE_BACKEND=storage` | **Build → Storage → Get started**. Budget alert qo'yib qo'ying (masalan $1). |
| **Spark** (bepul) | `VITE_FILE_BACKEND=firestore` *(fayl yuklash 5-bosqichda — Listening bilan qo'shiladi)* | Fayllar Firestore'da ~700 KB bo'laklarga bo'lib saqlanadi. Firestore bepul limiti 1 GB — audio va rasmlar uchun yetadi, Murphy PDF (30 MB) uchun ham yetadi, lekin sekinroq. |

### 5. Firebase CLI, qoidalar va deploy
```powershell
npm i -g firebase-tools
firebase login
firebase use --add            # loyihani tanlang
firebase deploy --only firestore:rules,firestore:indexes
firebase deploy --only storage   # faqat Blaze + Storage yoqilgan bo'lsa
```

### 6. Firebase AI Logic (Gemini)
**Build → AI Logic → Get started → Gemini Developer API** (Spark rejada ham bepul limit bilan ishlaydi).
API kalit kodda turmaydi — Firebase o'zi boshqaradi. Modellar `.env` da: `VITE_GEMINI_MODEL=gemini-3.5-flash` (kuchli: OCR, audio, Murphy) va `VITE_GEMINI_FAST_MODEL=gemini-flash-lite-latest` (tez: tarjima, testlar). Biri band yoki eskirgan bo'lsa, ilova ikkinchisiga o'tadi; Google yangi model chiqarsa shu yerda almashtirasiz.
(Google yangi model chiqarsa, shu yerda almashtirasiz).

### 7. App Check (reCAPTCHA v3)
1. <https://www.google.com/recaptcha/admin/create> → **reCAPTCHA v3** → domenlar: `localhost`, `<project-id>.web.app`, `<project-id>.firebaseapp.com` → **site key** va **secret key** ni oling.
2. Firebase Console → **Build → App Check → Apps** → web app → **reCAPTCHA** → *secret key* ni kiriting.
3. `.env`: `VITE_FIREBASE_APPCHECK_SITE_KEY=<site key>`
4. Lokal ishlash uchun: `VITE_FIREBASE_APPCHECK_DEBUG=true` → `npm run dev` → brauzer konsolida chiqqan **debug token**ni
   App Check → web app ⋮ → **Manage debug tokens** ga qo'shing.
5. Hammasi ishlayotganiga ishonch hosil qilgach: App Check → **APIs** → Cloud Firestore, Storage, Firebase AI Logic → **Enforce**.

### 8. YouTube Data API (ixtiyoriy, Murphy videolari uchun)
<https://console.cloud.google.com> → shu loyiha → **APIs & Services → Library → YouTube Data API v3 → Enable** →
**Credentials → Create credentials → API key** → kalitni *HTTP referrers* bilan cheklang (`localhost:5173/*`, `<project-id>.web.app/*`)
va *API restrictions* → YouTube Data API v3. `.env`: `VITE_YOUTUBE_API_KEY=...`
Kalit bo'lmasa, video havolalarini qo'lda joylash mumkin.

### 9. Deploy
```powershell
npm run deploy      # = npm run build && firebase deploy
```
Ilova manzili: `https://<project-id>.web.app`. Telefonda oching → brauzer menyusi → **"Bosh ekranga qo'shish"** (PWA).

---

## Birinchi ishga tushirish (seed)
Ilova birinchi marta Firebase'ga ulanganda `data/lesson-plan.json` (25 lesson) va `data/destination-b1.json` (14 unit, 1249 so'z)
Firestore'ga yoziladi. `users/me/meta/seed` hujjati bor bo'lsa qayta yozilmaydi; hujjat ID'lari doimiy, shuning uchun dublikat bo'lmaydi.

## Ma'lumotlar tuzilmasi (Firestore)
```
users/me/
  meta/seed                         { version, seededAt, count }
  lessons/{01..25}                  { number, title, note, murphyUnits[], murphyMiniTest, readingPassages[], readingMiniTest, destinationUnits[] }
  destinationUnits/{u03..u42}       { unit, title, sections[], lessons[] }
  destinationWords/{u03-s0-000}     { unit, section, sectionIndex, order, word, translation, example, exampleTranslation, group, learned }
```

## Loyiha tuzilmasi
```
data/                 tayyor JSON ma'lumotlar (seed manbasi)
public/               logo.svg, favicon, PWA ikonkalari
scripts/              bir martalik skriptlar (make-icons, keyin import-murphy)
src/
  components/         Layout, Logo, LessonCard, ...
  context/            AppProvider (anonim kirish, seed, lessonlar)
  hooks/              useTheme, ...
  lib/firebase.ts     Firebase ishga tushirish (.env, App Check)
  pages/              sahifalar
  services/           ma'lumotlar qatlami: db, seed, lessons, ai
  types/              TypeScript turlari
```

## Skriptlar
| Buyruq | Vazifasi |
|---|---|
| `npm run dev` | Lokal server |
| `npm run build` | Tekshiruv + production build |
| `npm run icons` | `public/logo.svg` dan favicon va PWA ikonkalarini qayta yaratish |
| `npm run deploy` | Build + Firebase Hosting'ga deploy |

## Murphy (English Grammar in Use) — bir martalik import

Kitob PDF'i unitlarga bir marta, kompyuterda ajratiladi. Natija `data/murphy/unit-XXX.json` ga yoziladi va darhol Firestore'ga (`users/me/murphyUnits`) ham yoziladi.
Sahifa rasmlari `data/murphy/pages/` ga saqlanadi (git'ga kirmaydi).

```powershell
npm run murphy -- --check                 # PDF'ni tekshirish: matn qatlami, Key to Exercises
npm run murphy                            # lesson-plan.json dagi unitlar (1–128)
npm run murphy -- --units 1-5,12          # tanlangan unitlar
npm run murphy -- --all                   # 1–145
npm run murphy -- --force --units 7       # tayyor unitni qayta ishlash
npm run murphy -- --seed                  # tayyor JSON'larni Firestore'ga qayta yozish (AI'siz)
```

- Har unit uchun Gemini chap (tushuntirish) va o'ng (mashqlar) sahifa rasmlarini, matn qatlamini va kitob oxiridagi **Key to Exercises** dan shu unit javoblarini oladi.
- Tayyor unitlar qayta ishlanmaydi: skript to'xtab qolsa, qayta ishga tushiring — xato bo'lganlari qayta urinib ko'riladi.
- Skript App Check debug token (`VITE_FIREBASE_APPCHECK_DEBUG`) orqali ishlaydi.
- PDF yo'li: `--pdf "C:\...\English Grammar in Use 4th edition- Raymond Murphy.pdf"` yoki `MURPHY_PDF` muhit o'zgaruvchisi.
- Ilovada asl sahifani ko'rish uchun PDF'ni **Kerakli fayllar → Murphy** ga yuklang (30 MB, bir necha daqiqa).

## Deploy holati

- Ilova: **https://home-work-8c624.web.app** (Firebase Hosting, PWA — telefonda brauzer menyusi → «Bosh ekranga qo'shish»).
- Qayta deploy: `npm run deploy` (build + `firebase deploy`). CLI loyiha egasi akkauntida bo'lishi kerak:
  `firebase login:use <loyiha egasi email>`.
- Jonli saytda App Check reCAPTCHA v3 orqali ishlaydi; lokal ishlashda (`npm run dev`) va `npm run murphy` skriptida — debug token.
- Tavsiya: hammasi ishlayotganiga ishonch hosil qilgach, Firebase Console → App Check → **APIs** → *Cloud Firestore* → **Enforce**.
  Shunda ma'lumotlarga faqat haqiqiy ilova (reCAPTCHA'dan o'tgan) kira oladi — parolsiz ilova uchun muhim himoya.
