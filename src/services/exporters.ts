import type { Definition } from '@/types'

export type ExportFormat = 'xlsx' | 'csv' | 'pdf' | 'docx' | 'json'

export const FORMAT_LABELS: Record<ExportFormat, string> = {
  xlsx: 'Excel (.xlsx)',
  csv: 'CSV',
  pdf: 'PDF',
  docx: 'Word (.docx)',
  json: 'JSON (zaxira, qayta import qilish mumkin)',
}

export interface LessonGroup {
  lesson: number
  topic: string
  items: Definition[]
}

const HEAD = ["So'z", "So'z tarjimasi", 'Definition', 'Definition tarjimasi']
const rowOf = (d: Definition) => [d.word, d.wordTranslation, d.definition, d.definitionTranslation]
const groupTitle = (g: LessonGroup) => `Lesson ${g.lesson}${g.topic ? ` — ${g.topic}` : ''}`

export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

function fileBase(groups: LessonGroup[]) {
  const date = new Date().toISOString().slice(0, 10)
  return groups.length === 1 ? `definitions-lesson-${groups[0].lesson}-${date}` : `definitions-${date}`
}

/** jsPDF standart shriftida o‘ ʻ kabi belgilar yo'q — oddiy apostrofga almashtiramiz */
const pdfSafe = (s: string) => s.replace(/[‘’ʻʼ]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-')

export async function exportDefinitions(groups: LessonGroup[], format: ExportFormat) {
  const base = fileBase(groups)

  if (format === 'json') {
    const data = {
      app: 'homework-english',
      type: 'definitions',
      version: 1,
      exportedAt: new Date().toISOString(),
      lessons: groups.map((g) => ({ lesson: g.lesson, topic: g.topic })),
      items: groups.flatMap((g) =>
        g.items.map((d) => ({
          id: d.id,
          lesson: d.lesson,
          word: d.word,
          wordTranslation: d.wordTranslation,
          definition: d.definition,
          definitionTranslation: d.definitionTranslation,
          order: d.createdAt,
        })),
      ),
    }
    return download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `${base}.json`)
  }

  if (format === 'csv') {
    const esc = (s: string | number) => `"${String(s).replace(/"/g, '""')}"`
    const lines = [['Lesson', 'Lesson nomi', ...HEAD], ...groups.flatMap((g) => g.items.map((d) => [g.lesson, g.topic, ...rowOf(d)]))]
    const csv = '﻿' + lines.map((l) => l.map(esc).join(',')).join('\r\n')
    return download(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${base}.csv`)
  }

  if (format === 'xlsx') {
    const XLSX = await import('xlsx')
    const wb = XLSX.utils.book_new()
    const used = new Set<string>()
    for (const g of groups) {
      const ws = XLSX.utils.aoa_to_sheet([HEAD, ...g.items.map(rowOf)])
      ws['!cols'] = [{ wch: 22 }, { wch: 26 }, { wch: 60 }, { wch: 60 }]
      let name = `Lesson ${g.lesson}`
      while (used.has(name)) name += '_'
      used.add(name)
      XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31))
    }
    if (!groups.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([HEAD]), 'Definitions')
    return XLSX.writeFile(wb, `${base}.xlsx`)
  }

  if (format === 'pdf') {
    const { jsPDF } = await import('jspdf')
    const { autoTable } = await import('jspdf-autotable')
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' })
    groups.forEach((g, i) => {
      if (i > 0) pdf.addPage()
      pdf.setFontSize(16)
      pdf.text(pdfSafe(groupTitle(g)), 40, 40)
      autoTable(pdf, {
        startY: 56,
        head: [HEAD.map(pdfSafe)],
        body: g.items.map((d) => rowOf(d).map(pdfSafe)),
        styles: { fontSize: 9, cellPadding: 4, valign: 'top' },
        headStyles: { fillColor: [79, 70, 229] },
        columnStyles: { 0: { cellWidth: 110, fontStyle: 'bold' }, 1: { cellWidth: 130 } },
        margin: { left: 40, right: 40 },
      })
    })
    return pdf.save(`${base}.pdf`)
  }

  if (format === 'docx') {
    const d = await import('docx')
    const cell = (text: string, bold = false, shade?: string) =>
      new d.TableCell({
        children: [new d.Paragraph({ children: [new d.TextRun({ text, bold, color: shade ? 'FFFFFF' : undefined })] })],
        shading: shade ? { fill: shade, type: d.ShadingType.CLEAR, color: 'auto' } : undefined,
      })
    const children: Array<InstanceType<typeof d.Paragraph> | InstanceType<typeof d.Table>> = []
    groups.forEach((g, i) => {
      children.push(new d.Paragraph({ text: groupTitle(g), heading: d.HeadingLevel.HEADING_1, pageBreakBefore: i > 0 }))
      children.push(
        new d.Table({
          width: { size: 100, type: d.WidthType.PERCENTAGE },
          rows: [
            new d.TableRow({ tableHeader: true, children: HEAD.map((h) => cell(h, true, '4F46E5')) }),
            ...g.items.map((it) => new d.TableRow({ children: rowOf(it).map((t, c) => cell(t, c === 0)) })),
          ],
        }),
      )
    })
    const doc = new d.Document({
      sections: [{ properties: { page: { size: { orientation: d.PageOrientation.LANDSCAPE } } }, children }],
    })
    return download(await d.Packer.toBlob(doc), `${base}.docx`)
  }
}

/** JSON zaxirani o'qish (Definitions eksporti yoki to'liq zaxiradan) */
export interface ImportedDefinitions {
  lessons: Array<{ lesson: number; topic: string }>
  items: Array<{
    id?: string
    lesson: number
    word: string
    wordTranslation?: string
    definition?: string
    definitionTranslation?: string
    order?: number
  }>
}

export function parseDefinitionsJson(text: string): ImportedDefinitions {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error("Fayl JSON formatida emas")
  }
  const d = data as Partial<ImportedDefinitions> & { type?: string }
  if (!d || !Array.isArray(d.items)) throw new Error("Bu Definitions zaxira fayli emas (items topilmadi)")
  const items = d.items.filter((x) => x && typeof x.word === 'string' && Number.isFinite(Number(x.lesson)))
  return { lessons: Array.isArray(d.lessons) ? d.lessons : [], items }
}
