import { plain, type Presentation } from './presentations'
import { download } from './exporters'

const fileBase = (p: Presentation) =>
  (p.topic || 'presentation')
    .replace(/[^\p{L}\d]+/gu, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50) || 'presentation'

const pdfSafe = (s: string) => s.replace(/[‘’ʻʼ]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-')

/** PDF: har slayd — alohida 16:9 sahifa; oxirida so'zlash matni sahifalari */
export async function exportPdf(p: Presentation) {
  const { jsPDF } = await import('jspdf')
  const W = 960
  const H = 540
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: [W, H] })
  const brand: [number, number, number] = [79, 70, 229]

  // Muqova
  pdf.setFillColor(...brand)
  pdf.rect(0, 0, W, H, 'F')
  pdf.setTextColor(255, 255, 255)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(40)
  pdf.text(pdf.splitTextToSize(pdfSafe(p.topic), W - 160), W / 2, H / 2 - 20, { align: 'center' })
  if (p.lesson) {
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(18)
    pdf.text(`Lesson ${p.lesson}`, W / 2, H / 2 + 50, { align: 'center' })
  }

  p.slides.forEach((s, i) => {
    pdf.addPage([W, H], 'landscape')
    pdf.setFillColor(...brand)
    pdf.rect(0, 0, W, 8, 'F')
    pdf.setTextColor(30, 30, 60)
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(30)
    pdf.text(pdf.splitTextToSize(pdfSafe(plain(s.title)), W - 120), 60, 80)
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(20)
    let y = 150
    for (const b of s.bullets) {
      const lines = pdf.splitTextToSize(pdfSafe(plain(b)), W - 170)
      pdf.setFillColor(...brand)
      pdf.circle(72, y - 6, 4, 'F')
      pdf.text(lines, 90, y)
      y += lines.length * 26 + 14
    }
    pdf.setFontSize(11)
    pdf.setTextColor(140, 140, 160)
    pdf.text(`${i + 1} / ${p.slides.length}`, W - 60, H - 24, { align: 'right' })
  })

  // So'zlash matni
  pdf.addPage([W, H], 'landscape')
  let y = 60
  pdf.setTextColor(30, 30, 60)
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(24)
  pdf.text('Speaker notes', 60, y)
  y += 36
  p.slides.forEach((s, i) => {
    const head = `${i + 1}. ${plain(s.title)}`
    const body = pdf.splitTextToSize(pdfSafe(plain(s.notes || '-')), W - 120)
    const need = 26 + body.length * 18 + 16
    if (y + need > H - 40) {
      pdf.addPage([W, H], 'landscape')
      y = 60
    }
    pdf.setFont('helvetica', 'bold')
    pdf.setFontSize(15)
    pdf.text(pdfSafe(head), 60, y)
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(13)
    pdf.text(body, 60, y + 22)
    y += need
  })
  pdf.save(`${fileBase(p)}.pdf`)
}

/** PowerPoint (.pptx): slaydlar + so'zlash matni notes'da, foydalanuvchi so'zlari qalin */
export async function exportPptx(p: Presentation) {
  const PptxGenJS = (await import('pptxgenjs')).default
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE'
  pptx.title = p.topic

  const cover = pptx.addSlide()
  cover.background = { color: '4F46E5' }
  cover.addText(p.topic, { x: 0.6, y: 2.4, w: 12.1, h: 1.6, fontSize: 40, bold: true, color: 'FFFFFF', align: 'center', fontFace: 'Calibri' })
  if (p.lesson) cover.addText(`Lesson ${p.lesson}`, { x: 0.6, y: 4.1, w: 12.1, h: 0.6, fontSize: 18, color: 'E0E7FF', align: 'center' })

  // **so'z** → qalin bo'lak
  const runs = (s: string) =>
    s
      .split(/(\*\*[^*]+\*\*)/)
      .filter(Boolean)
      .map((part) => (part.startsWith('**') ? { text: part.slice(2, -2), options: { bold: true, color: '4338CA' } } : { text: part }))

  p.slides.forEach((s, i) => {
    const sl = pptx.addSlide()
    sl.background = { color: 'FFFFFF' }
    sl.addShape('rect', { x: 0, y: 0, w: 13.33, h: 0.12, fill: { color: '4F46E5' }, line: { color: '4F46E5' } })
    sl.addText(plain(s.title), { x: 0.6, y: 0.4, w: 12.1, h: 1, fontSize: 32, bold: true, color: '1E1B4B', fontFace: 'Calibri' })
    sl.addText(
      s.bullets.flatMap((b, k) => runs(b).map((r, j) => ({ ...r, options: { ...(r as { options?: object }).options, bullet: j === 0, breakLine: j === runs(b).length - 1 && k < s.bullets.length - 1 } }))),
      { x: 0.8, y: 1.6, w: 11.8, h: 5, fontSize: 22, color: '334155', valign: 'top', paraSpaceAfter: 12, fontFace: 'Calibri' },
    )
    sl.addText(`${i + 1} / ${p.slides.length}`, { x: 11.5, y: 6.9, w: 1.4, h: 0.4, fontSize: 11, color: '94A3B8', align: 'right' })
    if (s.notes) sl.addNotes(plain(s.notes))
  })

  const blob = (await pptx.write({ outputType: 'blob' })) as Blob
  download(blob, `${fileBase(p)}.pptx`)
}
