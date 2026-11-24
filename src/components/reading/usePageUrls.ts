import { useEffect, useState } from 'react'
import { pageBlob, type ReadingPage } from '@/services/reading'

/** Sahifa rasmlari uchun blob URL'lar (fileId → url) */
export function usePageUrls(pages: ReadingPage[]) {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const key = pages.map((p) => p.fileId).join(',')

  useEffect(() => {
    let alive = true
    const created: string[] = []
    ;(async () => {
      for (const p of pages) {
        try {
          const b = await pageBlob(p)
          if (!alive) return
          const u = URL.createObjectURL(b)
          created.push(u)
          setUrls((m) => ({ ...m, [p.fileId]: u }))
        } catch {
          /* rasm o'chirilgan bo'lishi mumkin */
        }
      }
    })()
    return () => {
      alive = false
      created.forEach((u) => URL.revokeObjectURL(u))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return urls
}
