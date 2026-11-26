import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft, BookOpenText, Eye, EyeOff, Image as ImageIcon, ListChecks, Loader2, Pencil, RefreshCw, Sparkles } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { ExerciseView } from '@/components/exercises/ExerciseView'
import { CropImage } from '@/components/reading/CropImage'
import { RichText } from '@/components/reading/RichText'
import { usePageUrls } from '@/components/reading/usePageUrls'
import { WordPopover, type WordTarget } from '@/components/reading/WordPopover'
import { useApp } from '@/context/AppProvider'
import { useUi } from '@/context/UiProvider'
import {
  contentToPlain,
  generateReadingExercises,
  gradeShortAnswers,
  ocrPages,
  readingId,
  saveReading,
  useReadings,
  type ReadingBlock,
  type ReadingContent,
} from '@/services/reading'
import { normalizeExercises } from '@/services/exerciseGen'
import { setRecent } from '@/services/recent'
import { PagesManager } from './PagesManager'
import { BlockEditor } from './BlockEditor'

type Tab = 'text' | 'pages' | 'exercises'

/** Ketma-ket yashirin bloklarni bitta "Javobni ko'rsatish" guruhiga yig'ish */
function groupBlocks(blocks: ReadingBlock[]) {
  const out: Array<{ hidden: boolean; blocks: Array<{ b: ReadingBlock; i: number }> }> = []
  blocks.forEach((b, i) => {
    const h = !!b.hidden
    const last = out[out.length - 1]
    if (last && last.hidden === h && h) last.blocks.push({ b, i })
    else out.push({ hidden: h, blocks: [{ b, i }] })
  })
  return out
}

export default function ReadingPassage() {
  const { lesson: ls, index: ix } = useParams()
  const lessonNo = Number(ls)
  const index = Number(ix)
  const { lessons } = useApp()
  const { items, loading } = useReadings()
  const { toast, confirm } = useUi()
  const lesson = lessons.find((l) => l.number === lessonNo)
  const planTitle = lesson?.readingPassages[index - 1] ?? `Reading ${index}`
  const doc = items.find((r) => r.id === readingId(lessonNo, index))
  const pages = useMemo(() => doc?.pages ?? [], [doc?.pages])
  const urls = usePageUrls(pages)

  const [tab, setTab] = useState<Tab>('text')
  const [showOriginal, setShowOriginal] = useState(false)
  const [revealed, setRevealed] = useState<Set<number>>(new Set())
  const [word, setWord] = useState<WordTarget | null>(null)
  const [ocrStage, setOcrStage] = useState<string | null>(null)
  const [exBusy, setExBusy] = useState(false)
  const [editing, setEditing] = useState(false)

  // Foydalanuvchi o'zi bo'lim tanlamaguncha: matn bo'lsa — "Matn", hech narsa bo'lmasa — "Rasmlar".
  // (Ma'lumot kech yetib kelsa ham to'g'ri bo'limga qaytadi.)
  const userPickedTab = useRef(false)
  useEffect(() => {
    if (userPickedTab.current || loading) return
    setTab(doc?.content ? 'text' : pages.length === 0 ? 'pages' : 'text')
  }, [loading, doc?.content, pages.length])

  useEffect(() => {
    if (!lesson) return
    void setRecent('reading', { title: planTitle, subtitle: `Lesson ${lessonNo}`, url: `/reading/${lessonNo}/${index}` }).catch(() => {})
  }, [lesson, planTitle, lessonNo, index])

  const save = useCallback((data: Parameters<typeof saveReading>[3]) => saveReading(lessonNo, index, planTitle, data), [lessonNo, index, planTitle])

  async function runOcr() {
    if (!pages.length) return toast('Avval sahifa rasmlarini yuklang', 'error')
    if (doc?.content) {
      const ok = await confirm({ title: 'Qayta yaratish', message: "Matn qaytadan o'qiladi va hozirgi matn (qo'lda tuzatganlaringiz ham) almashtiriladi. Davom etilsinmi?", confirmText: 'Qayta yaratish' })
      if (!ok) return
    }
    setOcrStage('Boshlanmoqda…')
    try {
      const r = await ocrPages(pages, setOcrStage)
      const data: Parameters<typeof saveReading>[3] = { content: r.content }
      // Sahifadagi mashqlar yangilanadi, AI tuzgan mashqlar saqlanib qoladi
      const aiOnes = (doc?.exercises?.exercises ?? []).filter((e) => e.origin === 'ai')
      if (r.exercises.length || aiOnes.length) {
        data.exercises = { exercises: [...r.exercises, ...aiOnes], createdAt: Date.now() }
        data.exercisesSource = r.exercises.length ? 'page' : 'ai'
      }
      await save(data)
      toast(`Matn tayyor${r.exercises.length ? ` · sahifadan ${r.exercises.length} ta mashq topildi` : ''}`)
      setTab('text')
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setOcrStage(null)
    }
  }

  async function makeExercises() {
    if (!doc?.content) return
    const pageOnes = (doc.exercises?.exercises ?? []).filter((e) => e.origin !== 'ai')
    const hasAi = (doc.exercises?.exercises ?? []).some((e) => e.origin === 'ai')
    if (hasAi) {
      const ok = await confirm({ title: 'Mashqlarni qayta yaratish', message: "AI tuzgan mashqlar yangilari bilan almashtiriladi (kitob sahifasidagi mashqlar o'zgarmaydi).", confirmText: 'Qayta yaratish' })
      if (!ok) return
    }
    setExBusy(true)
    try {
      const s = await generateReadingExercises(doc.content)
      await save({ exercises: { ...s, exercises: [...pageOnes, ...s.exercises] }, exercisesSource: pageOnes.length ? 'page' : 'ai' })
      toast('Mashqlar tayyor')
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error')
    } finally {
      setExBusy(false)
    }
  }

  const content = doc?.content
  const exercises = useMemo(() => (doc?.exercises ? normalizeExercises(doc.exercises) : []), [doc?.exercises])
  const hasAiEx = exercises.some((e) => e.origin === 'ai')
  // Rasm izohi bo'lim sarlavhasi bilan bir xil bo'lsa — takrorlamaymiz
  const headingTexts = useMemo(
    () => new Set((content?.blocks ?? []).filter((b) => b.type === 'heading').map((b) => b.text.trim().toLowerCase())),
    [content],
  )
  const plain = useMemo(() => (content ? contentToPlain(content) : ''), [content])
  const grader = useCallback((its: Array<{ question: string; expected: string; answer: string }>) => gradeShortAnswers(plain, its), [plain])

  const onWord = useCallback((w: string, sentence: string, el: HTMLElement) => setWord({ word: w, sentence, rect: el.getBoundingClientRect() }), [])

  const tabs: Array<[Tab, string, typeof BookOpenText]> = [
    ['text', 'Matn', BookOpenText],
    ['pages', `Rasmlar (${pages.length})`, ImageIcon],
    ['exercises', `Mashqlar${exercises.length ? ` (${exercises.length})` : ''}`, ListChecks],
  ]

  const renderBlock = (b: ReadingBlock, i: number) => {
    if (b.type === 'heading')
      return (
        <h2 key={i} className={`font-sans font-bold text-amber-700 dark:text-amber-400 ${/^[IVXL]+\.?$/.test(b.text) ? 'pt-2 text-center text-lg' : 'pt-2 text-xl'}`}>
          {b.text}
        </h2>
      )
    if (b.type === 'figure') {
      const p = b.page !== undefined ? pages[b.page] : undefined
      const url = p && urls[p.fileId]
      return (
        <figure key={i} className="mx-auto my-2 max-w-md space-y-1.5">
          {p && b.box ? (
            url ? (
              <CropImage url={url} box={b.box} pageW={p.width} pageH={p.height} alt={b.text} />
            ) : (
              <div className="aspect-video animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
            )
          ) : null}
          {b.text && !headingTexts.has(b.text.trim().toLowerCase()) && (
            <figcaption className="text-center text-sm text-slate-600 italic dark:text-slate-400">{b.text}</figcaption>
          )}
        </figure>
      )
    }
    if (b.type === 'note')
      return (
        <p key={i} className="rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/50">
          <RichText text={b.text} onWord={onWord} />
        </p>
      )
    return (
      <p key={i} className="text-[17px] leading-relaxed">
        <RichText text={b.text} onWord={onWord} />
      </p>
    )
  }

  if (loading) return <p className="py-10 text-center text-sm text-slate-500">Yuklanmoqda…</p>

  return (
    <div className={showOriginal && tab === 'text' && pages.length ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] lg:gap-6' : ''}>
      <div className="min-w-0 space-y-5">
        <Link to={`/reading?lesson=${lessonNo}`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
          <ArrowLeft size={16} /> Reading
        </Link>
        <PageHeader title={planTitle} subtitle={`Lesson ${lessonNo}${lesson?.readingMiniTest ? ` · ${lesson.readingMiniTest}` : ''}`} />

        <div className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 p-1 dark:border-slate-800">
          {tabs.map(([t, label, Icon]) => (
            <button key={t} className={`btn flex-1 !py-1.5 whitespace-nowrap ${tab === t ? 'bg-brand-600 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`} onClick={() => {
                userPickedTab.current = true
                setTab(t)
              }}>
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>

        {ocrStage && (
          <div className="card flex items-center gap-3 p-4 text-sm text-brand-700 dark:text-brand-300">
            <Loader2 size={18} className="animate-spin" /> {ocrStage}
          </div>
        )}

        {tab === 'pages' && (
          <PagesManager
            pages={pages}
            urls={urls}
            onChange={(p) => save({ pages: p })}
            onOcr={runOcr}
            ocrBusy={!!ocrStage}
            hasContent={!!content}
          />
        )}

        {tab === 'text' &&
          (!content ? (
            <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center text-sm text-slate-500">
              <BookOpenText size={36} className="text-amber-500" />
              {pages.length ? (
                <>
                  <p>{pages.length} ta rasm yuklangan. AI ularni o'qib, matnga aylantiradi.</p>
                  <button className="btn-primary" onClick={runOcr} disabled={!!ocrStage}>
                    <Sparkles size={16} /> Matnga aylantirish
                  </button>
                </>
              ) : (
                <>
                  <p>Kitob sahifasining suratlarini yuklang — AI ularni matnga aylantiradi.</p>
                  <button className="btn-primary" onClick={() => setTab('pages')}>
                    <ImageIcon size={16} /> Rasm yuklash
                  </button>
                </>
              )}
            </div>
          ) : editing ? (
            <BlockEditor
              content={content}
              pages={pages}
              urls={urls}
              onCancel={() => setEditing(false)}
              onSave={async (c: ReadingContent) => {
                await save({ content: c })
                setEditing(false)
                toast('Matn saqlandi')
              }}
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <p className="mr-auto text-xs text-slate-500">So'zni bossangiz — tarjimasi chiqadi va Definitions'ga qo'shish mumkin.</p>
                {pages.length > 0 && (
                  <button className="btn-ghost !px-2.5 !py-1.5" onClick={() => setShowOriginal((v) => !v)}>
                    <ImageIcon size={16} /> {showOriginal ? 'Asl rasmni yopish' : 'Asl rasm'}
                  </button>
                )}
                <button className="btn-ghost !px-2.5 !py-1.5" onClick={() => setEditing(true)}>
                  <Pencil size={16} /> Tuzatish
                </button>
                <button className="btn-ghost !px-2.5 !py-1.5" onClick={runOcr} disabled={!!ocrStage}>
                  <RefreshCw size={16} /> Qayta yaratish
                </button>
              </div>
              <article className="card space-y-4 px-5 py-6 font-serif sm:px-10 sm:py-8">
                <header className="space-y-1 pb-2 text-center font-sans">
                  <h1 className="text-2xl font-bold">{content.title || planTitle}</h1>
                  {content.subtitle && <p className="text-lg font-semibold text-slate-600 dark:text-slate-400">{content.subtitle}</p>}
                </header>
                {groupBlocks(content.blocks).map((g, gi) =>
                  g.hidden ? (
                    <div key={gi}>
                      {revealed.has(gi) ? (
                        <div className="space-y-4 rounded-xl border-l-4 border-emerald-400 bg-emerald-50/40 py-2 pr-2 pl-4 dark:bg-emerald-500/5">
                          {g.blocks.map(({ b, i }) => renderBlock(b, i))}
                          <button className="btn-ghost !px-2 !py-1 font-sans text-xs" onClick={() => setRevealed((s) => new Set([...s].filter((x) => x !== gi)))}>
                            <EyeOff size={14} /> Yashirish
                          </button>
                        </div>
                      ) : (
                        <button
                          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-emerald-300 py-3 font-sans text-sm font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-400 dark:hover:bg-emerald-500/10"
                          onClick={() => setRevealed((s) => new Set(s).add(gi))}
                        >
                          <Eye size={16} /> Javobni ko'rsatish
                        </button>
                      )}
                    </div>
                  ) : (
                    g.blocks.map(({ b, i }) => renderBlock(b, i))
                  ),
                )}
              </article>
            </>
          ))}

        {tab === 'exercises' && (
          <div className="space-y-4">
            <div className="card flex flex-wrap items-center gap-3 p-4">
              <Sparkles size={20} className="text-amber-500" />
              <p className="min-w-0 flex-1 text-sm text-slate-600 dark:text-slate-400">
                {!content
                  ? 'Avval matnni yarating — mashqlar matn asosida tuziladi.'
                  : exercises.some((e) => e.origin !== 'ai')
                    ? `Kitob sahifasidan ${exercises.filter((e) => e.origin !== 'ai').length} ta mashq olingan (javoblarini AI tuzgan).${
                        hasAiEx ? ` Qo'shimcha ${exercises.filter((e) => e.origin === 'ai').length} ta mashqni AI tuzgan.` : " Matn bo'yicha qo'shimcha mashqlarni AI tuzib berishi mumkin."
                      }`
                    : hasAiEx
                      ? 'Mashqlarni AI matn asosida tuzgan.'
                      : "Sahifada mashq topilmadi — AI matn asosida mashqlar tuzib beradi (tushunish savollari, True/False, qisqa javob, lug'at)."}
              </p>
              {content && (
                <button className={hasAiEx ? 'btn-outline' : 'btn-primary'} onClick={makeExercises} disabled={exBusy}>
                  {exBusy ? <Loader2 size={16} className="animate-spin" /> : hasAiEx ? <RefreshCw size={16} /> : <Sparkles size={16} />}
                  {exBusy ? 'Tuzilmoqda…' : hasAiEx ? 'AI mashqlarini qayta yaratish' : exercises.length ? "AI bilan mashq qo'shish" : 'Mashq yaratish'}
                </button>
              )}
            </div>
            {exercises.map((ex, i) => (
              <ExerciseView key={`${doc?.exercises?.createdAt}-${i}`} exercise={ex} index={i} grader={grader} />
            ))}
          </div>
        )}
      </div>

      {showOriginal && tab === 'text' && pages.length > 0 && (
        <aside className="sticky top-4 hidden max-h-[calc(100dvh-2rem)] space-y-3 overflow-y-auto lg:block">
          {pages.map((p, i) => (urls[p.fileId] ? <img key={p.fileId} src={urls[p.fileId]} alt={`Sahifa ${i + 1}`} className="w-full rounded-xl shadow" /> : null))}
        </aside>
      )}
      {showOriginal && tab === 'text' && pages.length > 0 && (
        <div className="fixed inset-0 z-40 overflow-y-auto bg-black/90 p-3 lg:hidden" onClick={() => setShowOriginal(false)}>
          {pages.map((p, i) => (urls[p.fileId] ? <img key={p.fileId} src={urls[p.fileId]} alt={`Sahifa ${i + 1}`} className="mb-3 w-full rounded-lg" /> : null))}
        </div>
      )}

      <WordPopover target={word} lesson={lessonNo} onClose={() => setWord(null)} />
    </div>
  )
}
