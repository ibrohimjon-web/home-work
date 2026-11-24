# LOYIHA: Shaxsiy ingliz tili uy vazifalari ilovasi (web)

Sen tajribali full-stack dasturchisan. Men uchun shaxsiy web ilova yarat. Ilovadan faqat men o'zim foydalanaman. U ingliz tili darslari bo'yicha uy vazifalarimni bir joyda saqlash, takrorlash va mashq qilish uchun kerak.

Ishni bosqichma-bosqich qil (pastdagi "Ish tartibi" bo'limiga qara). Har bosqich oxirida ilova ishga tushadigan holatda bo'lsin. Keyingi bosqichga o'tishdan oldin menga nima qilinganini qisqacha ayt.

---

## 0. Mening materiallarim (avval shularni ko'rib chiq)

**Loyiha papkasi:** `C:\Users\Algoritm\OneDrive\Desktop\web-home-work` (shu yerda ishlaysan).

**Tayyor ma'lumotlar (loyiha ichida, `data/` papkasida):**
- `data/lesson-plan.json` — kursimning rejasi (Level 4, 25 ta lesson). Har bir lesson uchun: qaysi **Murphy unitlari** o'tiladi, qaysi **Reading matnlari** o'qiladi va mini test raqami. Masalan, Lesson 1: Murphy Units 1–5 va Reading "Beautiful Natural Places — Guess Where?". Lesson 13 — FAKE FINAL, Lesson 22–25 — Murphy bo'yicha REVISION.
- `data/destination-b1.json` — Destination B1 lug'at kitobidan **oldindan ajratib olingan** 1249 ta so'z. Unitlar: 3, 6, 9 … 42 (14 ta). Har unitda 5 ta sarlavha bor: Topic vocabulary, Phrasal verbs, Prepositional phrases, Word formation, Word patterns. Har so'z quyidagi ko'rinishda: `{ word, translation, example, exampleTranslation, group? }`. `group` — Word patterns ichidagi adjectives/verbs/nouns. Tarjimalar o'zbekcha.

**Asl fayllar:** `C:\Users\Algoritm\OneDrive\Desktop\work-uchun-kerakliklar`
- `English Grammar in Use 4th edition- Raymond Murphy.pdf` (~30 MB)
- `Destination B1 tarjimalari.pdf` (87 bet. Bu asl Destination kitobi emas, uning Vocabulary qismining o'zbekcha tarjimalar kitobi; ichida mashqlar yo'q)
- `reading/` — Reading kitobi sahifalarining telefonda olingan rasmlari (≈30 ta jpg). Ba'zilari **90° burilgan**. Sahifa ortidagi matn ko'zga xira **teskari** ko'rinib turadi. Matn ichida rangli rasmlar va ularning izohlari bor (masalan, "El Capitan, Yosemite National Park…"). Bo'limlar rim raqamlari (I, II, III, IV) yoki kichik sarlavhalar (Origin, Styles) bilan ajratilgan. Bitta matn odatda 2–4 ta rasmga to'g'ri keladi.
- `dars-jadval/` — kurs jadvali rasmlari (`lesson-plan.json` shulardan olingan).

Fayl OneDrive'da bo'lgani uchun ochilmasa, menga ayt: kompyuterga yuklab qo'yaman ("Always keep on this device").

**Ilovaning asosiy o'qi — Lesson.** Bosh sahifada Lesson 1…25 kartochkalari bo'lsin. Har kartochkada shu lessonga tegishli hamma narsa turadi: Murphy unitlari, Reading matnlari, Definitions, Listening, Presentation va mini test belgisi. Shu bilan birga har bo'lim menyudan alohida ham ochilsin. Birinchi ishga tushirishda `lesson-plan.json` va `destination-b1.json` Firestore'ga bir martalik **seed** qilinsin (qayta ishga tushirilganda dublikat qilmasin).

---

## 1. Texnik talablar

- **Frontend:** React + Vite + TypeScript + Tailwind CSS, react-router.
- **Ma'lumotlar bazasi:** Firebase (Firestore — matnli ma'lumotlar, Firebase Storage — audio, PDF, rasm fayllari).
- **Hosting:** Firebase Hosting.
- **AI funksiyalar:** Firebase AI Logic (Gemini) orqali — API kalit kodda ochiq turmasligi uchun. Firebase App Check'ni yoq.
- **Kutubxonalar:** `pdfjs-dist` (PDF ochish va matn olish), `xlsx`/SheetJS (Excel eksport), `jspdf` + `jspdf-autotable` (PDF eksport), YouTube IFrame Player API.
- **Parol/login yo'q.** Ilova ochilganda Firebase Anonymous Auth orqali jimgina kirsin, foydalanuvchi hech narsa kiritmasin. Hamma ma'lumot bitta umumiy yo'lda (`users/me/...`) saqlansin, shunda qaysi qurilmadan kirmay bir xil ma'lumot chiqadi. Firestore va Storage qoidalari: `request.auth != null`.
- Firebase sozlamalarini `.env` fayldan o'qi (`VITE_FIREBASE_...`). `.env.example` faylini yarat va unda qaysi qiymatlar kerakligini yoz.
- Ilova telefonda ham qulay ishlasin (responsive) va PWA bo'lsin (telefon ekraniga o'rnatish mumkin bo'lsin).
- **Interfeys tili:** o'zbekcha (lotin). O'quv kontenti inglizcha.
- Har bir bo'limda: qidiruv, lesson bo'yicha filtr, tahrirlash va o'chirish (o'chirishdan oldin tasdiq so'ralsin).

## 2. Logo va dizayn

- Ilova uchun o'ziga xos **SVG logo** yarat (kitob + quloqchin yoki "nutq pufakchasi" g'oyasi; oddiy, esda qoladigan). Undan favicon va PWA ikonkalarini (192px, 512px) ham chiqar.
- Toza, zamonaviy dizayn, yorug' va qorong'i rejim.
- Chap tomonda (telefonda pastda) menyu: Definitions, Testlar, Listening, Presentation, Murphy, Destination, Reading.

---

## 3. Bo'limlar

### 3.1 Definitions (so'zlar)

**Kiritish:**
- Avval **lesson raqami** va **lesson nomi** kiritiladi, keyin so'zlar qo'shiladi.
- Har bir yozuvda 4 ta maydon bor: **So'z**, **So'z tarjimasi**, **Definition (inglizcha ta'rif)**, **Definition tarjimasi**.
- **Jadvalni joylash (eng muhim):** men Word / Excel / Google Sheets'dagi tayyor jadvalni nusxalab, bitta katta maydonga `Ctrl+V` qilaman. Ilova buni avtomatik ustunlarga ajratsin:
  - Tab bilan ajratilgan qatorlarni (Excel/Sheets'dan nusxa) va HTML jadvalni (Word'dan nusxa — `clipboardData` ichidagi `text/html`) tushunsin.
  - Agar birinchi qator sarlavha bo'lsa, uni o'tkazib yuborsin.
  - Saqlashdan oldin **ko'rib chiqish jadvali** chiqsin: har bir katakni tahrirlash, qatorni o'chirish mumkin bo'lsin.
  - Agar qatorda faqat 2 ta ustun bo'lsa (so'z va ta'rif), bo'sh qolgan tarjimalarni "AI bilan tarjima qilish" tugmasi to'ldirib bersin (men tekshirib keyin saqlayman).
- Qo'lda bittalab qo'shish formasi ham bo'lsin.
- **Oldingi ma'lumotlar hech qachon o'chib ketmasin.** Yangi qo'shilganlar mavjudlariga qo'shiladi. Bitta lessonda bir xil so'z ikki marta kelsa, ogohlantirsin (qo'shaymi / o'tkazib yuboraymi / ustiga yozaymi).

**Ko'rish:**
- Lessonlar ro'yxati, ichiga kirsa so'zlar jadvali.
- Kartochka rejimi (old tomonda so'z, orqasida tarjima va ta'rif).
- So'zni ovoz chiqarib o'qish (Web Speech API, inglizcha talaffuz).

**Yuklab olish:**
- "Yuklab olish" tugmasi bosilganda format tanlanadi: **Excel (.xlsx), CSV, PDF, Word (.docx), JSON**.
- Hamma lessonni yoki tanlangan lessonlarni yuklab olish mumkin bo'lsin.
- JSON zaxira nusxasini qaytadan **import** qilish ham mumkin bo'lsin.

### 3.2 Testlar (alohida bo'lim)

Testlar Definitions'dagi so'zlardan tuziladi. Ixtiyoriy ravishda Destination so'zlarini ham qo'shish mumkin bo'lsin.

**Test sozlamalari:**
- Manba: **hamma lessonlar**, **bitta lesson** yoki **bir nechta tanlangan lesson**.
- Savollar soni (10 / 20 / 50 / hammasi), aralashtirish.
- Test turlari (bittasini yoki bir nechtasini aralash tanlash mumkin):
  1. So'z → to'g'ri definitionni tanlash (4 variant)
  2. Definition → to'g'ri so'zni tanlash
  3. So'z → tarjima (4 variant)
  4. Tarjima → inglizcha so'z (4 variant)
  5. Definition berilgan, so'zni **yozib** kiritish (imloni tekshiradi, katta-kichik harf va ortiqcha probellar hisobga olinmaydi)
  6. Moslashtirish (5–8 so'zni definitionlari bilan juftlash)
  7. Bo'sh joyni to'ldirish (AI shu so'z bilan gap tuzadi, so'z o'rniga ___ qo'yiladi)
- Noto'g'ri variantlar shu lessondagi (yoki tanlangan to'plamdagi) boshqa so'zlardan olinadi.

**Natija:**
- Har savoldan keyin yoki test oxirida to'g'ri/noto'g'ri, to'g'ri javob ko'rsatiladi.
- Ball, foiz, sarflangan vaqt.
- "Xatolarni qayta ishlash" tugmasi — faqat xato qilingan so'zlardan yangi test.
- Test tarixi Firestore'da saqlanadi. Eng ko'p xato qilinadigan so'zlar ro'yxati ham bo'lsin.

### 3.3 Listening

**Kiritish:** dars nomi (va lesson raqami) kiritiladi, audio fayl yuklanadi (mp3, m4a, wav, ogg). Fayl Firebase Storage'ga tushadi.

**Pleyer funksiyalari:**
- Play / pauza, oldinga va orqaga 5 soniya, progress chizig'i bo'ylab surish.
- Tezlik: 0.5x, 0.75x, 1x, 1.25x, 1.5x, 2x.
- **Takrorlash:** butun audioni N marta takrorlash (soni tanlanadi), hamda A–B oralig'ini belgilab, faqat o'sha qismni takrorlash.
- Klaviatura: Probel — pauza, ← → — 5 soniya.
- Oxirgi to'xtagan joyni eslab qolsin.

**Matn (transcript):**
- "Matnga aylantirish" tugmasi — audio Gemini'ga yuboriladi va matn (vaqt belgilari bilan, gaplarga bo'lingan) qaytadi. Matn Firestore'da saqlanadi, qayta-qayta so'rov yuborilmaydi.
- Matnni qo'lda kiritish yoki tahrirlash ham mumkin bo'lsin.
- Audio o'ynaganda hozirgi gap matnda ajralib (highlight) tursin. Gapni bossa, audio o'sha joydan boshlansin.
- Matnni yashirish/ko'rsatish tugmasi (avval matnsiz tinglash uchun).

### 3.4 Presentation

- Men **mavzu**ni va unda **nimalar so'ralishini** (savollar/talablar ro'yxati) yozaman.
- "Yaratish" tugmasi — AI shu talablarga moslab taqdimot tuzadi: slaydlar (sarlavha + 3–5 band), har slayd uchun so'zlash matni (speaker notes), sodda B1–B2 darajadagi ingliz tilida. Iloji boricha Definitions va Destination'dagi so'zlarimni ishlatsin va ularni ajratib ko'rsatsin.
- **Qo'lda kiritish** ham bo'lsin: slaydlarni o'zim yozaman yoki AI yozganini tahrirlayman (slayd qo'shish, o'chirish, tartibini o'zgartirish).
- Ko'rish rejimlari: slayd-shou (to'liq ekran, ← → bilan almashtirish) va "nutq matni" rejimi (faqat gapiradigan matn, katta shriftda).
- Eksport: PDF va PowerPoint (.pptx, `pptxgenjs` bilan).

### 3.5 Murphy (English Grammar in Use)

**Fayllar:**
- "Kerakli fayllar" bo'limi — men kitob PDF'ini (va boshqa kerakli fayllarni) yuklayman. Fayl Storage'ga tushadi va ilova ichida ochiladi (pdf.js bilan).

**Kitobni tartiblash:**
- Kitob: *English Grammar in Use, 4th edition* (145 unit; har unit — chap sahifada tushuntirish, o'ng sahifada mashqlar). Avval PDF'ni tekshir: matn olinadimi yoki skanmi, oxirida **Key to Exercises** bormi. Buni menga xabar qil.
- Ajratishni brauzerda emas, **bir martalik Node skript** (`scripts/import-murphy.ts`) bilan kompyuterda qil. Natija `data/murphy/unit-XXX.json` fayllariga yozilsin, keyin Firestore'ga seed qilinsin. Sahifa rasmlarini ham (PNG) saqlab qo'y, ilovada asl sahifani ko'rsatish uchun kerak.
- Avval faqat `lesson-plan.json` dagi unitlarni (1–128 orasidagilar) ishla, qolganlarini keyin.
- PDF'dan matn olinib, **unitlarga** ajratiladi (Unit 1, Unit 2, ...). Har bir unit uchun: unit raqami, nomi, tushuntirish qismi (chap sahifa), mashqlar (o'ng sahifa) va javoblar kaliti (kitob oxiridagi Key bo'lsa).
- Ajratishda Gemini yordam bersin, natija JSON ko'rinishida saqlansin. Har unitni men **ko'rib chiqib tuzatishim** mumkin bo'lsin (PDF sahifasi yonma-yon ko'rinib tursin).
- Juda ko'p so'rov yubormaslik uchun bu ishni unit-unit qil va natijani saqla (qayta ishlamasin).

**Videolar:**
- Shu YouTube pleylistdagi videolarni olib kel: https://www.youtube.com/playlist?list=PLmhDQl_rIXMz1-kG29osCFVCi4DniKxmB
- Pleylistni YouTube Data API v3 orqali o'qi (kalit `.env` da). Kalit bo'lmasa, video havolalarini qo'lda joylash yo'li ham bo'lsin.
- Video nomidagi unit raqamiga qarab har videoni tegishli unitga avtomatik biriktir. Mos kelmaganlarini qo'lda biriktirish mumkin bo'lsin.

**Video pleyer (YouTube IFrame API + o'zimizning boshqaruv tugmalari):**
- Play/pauza, 5 soniya oldinga/orqaga (tugma va ← → klaviatura), tezlikni tanlash.
- **Bosib tursa 2x:** video ustida (yoki maxsus tugmada) sichqoncha/barmoq bosib turilsa 2x tezlikda o'ynaydi, qo'yib yuborilsa oldingi tezlikka qaytadi.
- To'liq ekran (video va bizning tugmalar birga).
- Har video uchun oxirgi to'xtagan joy saqlansin.

**Unit sahifasi:**
- Yuqorida video, ostida kitobdagi tushuntirish, keyin mashqlar.
- **"Qoidani tushuntir" tugmasi** — AI shu unit qoidasini o'zbek tilida sodda tushuntiradi (inglizcha atamalar qavsda), jadval/sxema bilan, va misollar keltiradi. Misollarda iloji boricha **Definitions va Destination'dagi mening so'zlarim** ishlatilsin. Natija saqlanadi.
- **Interaktiv mashqlar:** kitobdagi mashqlar ilovada bajariladigan bo'lsin (bo'sh joyni yozish, variant tanlash, gapni to'g'rilash). "Tekshirish" tugmasi javoblarni tekshiradi, to'g'ri/xatoni rangda ko'rsatadi va to'g'ri javobni chiqaradi. Kitobda javob kaliti bo'lmasa, AI javoblarni tuzadi va ular "AI javobi" deb belgilanadi.
- **"Javoblarni ko'rsatish"** tugmasi — mashqlarning to'liq yechimini ko'rsatadi.
- AI shu unit bo'yicha qo'shimcha mashq ham tuza olsin (mening so'zlarim bilan).
- Unitlar bo'yicha progress: qaysi unit tugagan, mashq natijalari.
- Murphy sahifasida unitlar lesson bo'yicha guruhlangan bo'lsin (Lesson 1 → Units 1–5 …, `lesson-plan.json` dan).

### 3.6 Destination (lug'at kitobi)

- Ma'lumot `data/destination-b1.json` dan olinadi, PDF'ni AI bilan qayta ajratish **kerak emas**. Asl PDF'ni "Kerakli fayllar"ga yuklab, yonida ochib ko'rish mumkin bo'lsin.
- Tuzilish: **Unit** (3, 6, 9 … 42, nomi bilan, masalan "Unit 3. Fun and Games") → **sarlavha** (Topic vocabulary / Phrasal verbs / Prepositional phrases / Word formation / Word patterns) → so'zlar. Word patterns ichida adjectives / verbs / nouns kichik guruhlari ko'rinsin.
- Ikki xil ko'rinish:
  - **So'zlar** — jadval: so'z | tarjima.
  - **Matn** — har so'z ostida misol gap va uning tarjimasi, kitob uslubida chiroyli formatda. Gapdagi o'sha so'z ajratib (bold) ko'rsatiladi.
- Destination unit raqamlari mening lesson raqamlarimga to'g'ri kelmaydi, shuning uchun har unitni istalgan lessonga **qo'lda biriktirish** mumkin bo'lsin.
- So'zni tahrirlash, yangi so'z qo'shish, talaffuzni eshitish, "o'rgandim" deb belgilash.
- Kartochka rejimi va Testlar bo'limida manba sifatida tanlash (unit va sarlavha bo'yicha filtr bilan). Misol gaplardan "bo'sh joyni to'ldirish" testi tayyor chiqadi: gapdagi so'z ___ bilan almashtiriladi.
- Bu kitobda mashqlar yo'q, shuning uchun mashqlarni AI shu unit so'zlaridan tuzib bersin ("Mashq yaratish" tugmasi).

### 3.7 Reading

- Reading mavzulari `lesson-plan.json` dan olinadi. Bitta lessonda 1–3 ta matn bo'lishi mumkin (masalan, Lesson 21 da 3 ta). Har matn alohida sahifa.
- Men oddiy **rasm** (telefonda olingan kitob sahifasi surati) yuklayman — bitta matnga bir nechta rasm, tartibini surib o'zgartirish mumkin bo'lsin.
- Rasm yuklanganda: avval EXIF bo'yicha va kerak bo'lsa AI aniqlagan holda **avtomatik to'g'ri burilsin**, hajmi kichraytirilsin (≈1600px).
- AI rasmni **matnga aylantiradi** (OCR) va tuzilmaga ajratadi: sarlavha, bo'limlar (I, II, III yoki "Origin", "Styles" kabi kichik sarlavhalar), paragraflar, rasm izohlari, savollar/mashqlar. Sahifa ortidan ko'rinib turgan xira teskari matnni **e'tiborsiz qoldirsin**. Kursiv so'zlar (masalan *aurora borealis*) kursiv qolsin.
- Matn ichidagi rangli rasmlarni AI chegaralari (bounding box) bilan topsin. Ilova ularni asl rasmdan kesib olib, matndagi o'z joyiga izohi bilan qo'ysin.
- Matn ekranda chiroyli, o'qishga qulay stilda chiqadi (sarlavhalar, paragraflar, kerakli joylarda ajratilgan so'zlar). Asl rasmni ham yonida ko'rish mumkin bo'lsin.
- Kerakli joylarda rasmlar ham matn ichida o'z joyida tursin (asl rasmdan kesib olingan yoki to'liq rasm).
- **Mashqlar bajariladigan** bo'lsin: True/False, variant tanlash, bo'sh joy to'ldirish, savolga qisqa javob yozish, moslashtirish.
- Agar rasmlarda mashq bo'lmasa (ko'p sahifalarda faqat matn bor), AI matn asosida mashq tuzsin: tushunish savollari, True/False, matndagi qiyin so'zlar bo'yicha lug'at mashqi. "Guess Where?" kabi matnlarda javob (joy nomi) avval yashirin turib, "Ko'rsatish" bosilganda chiqsin.
- "Tekshirish" — javoblarni tekshiradi, xatolarni ko'rsatadi va **to'g'ri javobni** chiqaradi. Ochiq savollarga AI baho beradi va izoh yozadi.
- Matndagi istalgan so'zni bossa, tarjimasi chiqsin va uni bitta tugma bilan Definitions'ga qo'shish mumkin bo'lsin.
- OCR natijasini qo'lda tuzatish mumkin bo'lsin.

---

## 4. Umumiy talablar

- AI natijalarining hammasi (tarjima, transcript, tushuntirish, OCR, taqdimot) Firestore'da saqlanadi, qayta ochilganda yangi so'rov yuborilmaydi. "Qayta yaratish" tugmasi alohida bo'lsin.
- AI javoblarini **JSON sxema** bilan so'ra (structured output), xato kelsa foydalanuvchiga tushunarli xabar ko'rsat.
- Katta fayllarni yuklashda progress ko'rsatilsin.
- Bosh sahifa (Dashboard): oxirgi qo'shilgan lessonlar, test natijalari statistikasi, davom ettirish (oxirgi ochilgan audio/video/unit).
- To'liq zaxira: hamma ma'lumotni bitta JSON faylga eksport/import qilish.
- Kod toza, komponentlarga bo'lingan, ma'lumotlar bilan ishlash alohida `services/` qatlamida bo'lsin.

## 5. Ish tartibi (bosqichlar)

1. Loyiha tuzilmasi, Firebase ulanishi, anonim kirish, logo, menyu va dizayn tizimi. `README.md` da Firebase loyihasini qanday sozlash (Firestore, Storage, Anonymous Auth, AI Logic, App Check yoqish) va deploy qilishni qadamma-qadam yoz. `data/` dan seed qilish va Lesson 1–25 bosh sahifasi.
2. Definitions (jadvalni joylash, ko'rib chiqish, eksport/import).
3. Destination (tayyor JSON'dan ko'rish, kartochkalar).
4. Testlar bo'limi (Definitions + Destination manbalari).
5. Listening (pleyer + transcript).
6. Reading (rasm → matn → interaktiv mashqlar). Sinov uchun `reading/` papkadagi Lesson 1 rasmlarini ishlat.
7. Murphy (PDF → unitlar, videolar, pleyer, tushuntirish, mashqlar).
8. Presentation.
9. Yakuniy tekshiruv: telefonda ko'rinish, xatolar, PWA, Firebase Hosting'ga deploy.

Boshlashdan oldin menga savollaring bo'lsa, ularni bitta ro'yxat qilib so'ra. Keyin 1-bosqichdan boshla.
