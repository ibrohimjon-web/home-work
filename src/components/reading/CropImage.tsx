/**
 * Asl sahifa rasmidan bir bo'lakni CSS bilan kesib ko'rsatish (alohida fayl saqlanmaydi).
 * box: [ymin, xmin, ymax, xmax], 0..1000
 */
export function CropImage({
  url,
  box,
  pageW,
  pageH,
  alt,
  className = '',
}: {
  url: string
  box: number[]
  pageW: number
  pageH: number
  alt: string
  className?: string
}) {
  const [y0, x0, y1, x1] = box.map((v) => v / 1000)
  const bw = Math.max(0.01, x1 - x0)
  const bh = Math.max(0.01, y1 - y0)
  const aspect = (bw * pageW) / (bh * pageH)
  return (
    <div
      role="img"
      aria-label={alt}
      className={`w-full rounded-lg bg-slate-100 bg-no-repeat shadow-sm dark:bg-slate-800 ${className}`}
      style={{
        aspectRatio: String(aspect),
        backgroundImage: `url(${url})`,
        backgroundSize: `${100 / bw}% ${100 / bh}%`,
        backgroundPosition: `${bw >= 1 ? 0 : (x0 / (1 - bw)) * 100}% ${bh >= 1 ? 0 : (y0 / (1 - bh)) * 100}%`,
      }}
    />
  )
}
