/**
 * Rasmni brauzerda tayyorlash: EXIF bo'yicha burish, kichraytirish, kerak bo'lsa qo'shimcha burish.
 */

export interface PreparedImage {
  blob: Blob
  width: number
  height: number
}

async function toBitmap(src: Blob): Promise<ImageBitmap> {
  // imageOrientation: 'from-image' — EXIF Orientation hisobga olinadi
  return createImageBitmap(src, { imageOrientation: 'from-image' })
}

function canvasToBlob(c: HTMLCanvasElement, quality = 0.85): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Rasmni saqlab bo'lmadi"))), 'image/jpeg', quality))
}

/** EXIF bo'yicha to'g'rilab, uzun tomoni maxSide dan oshmaydigan JPEG qiladi */
export async function prepareImage(src: Blob, maxSide = 1600, rotate: 0 | 90 | 180 | 270 = 0, quality = 0.85): Promise<PreparedImage> {
  const bmp = await toBitmap(src)
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * scale)
  const h = Math.round(bmp.height * scale)
  const swap = rotate === 90 || rotate === 270
  const c = document.createElement('canvas')
  c.width = swap ? h : w
  c.height = swap ? w : h
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.translate(c.width / 2, c.height / 2)
  ctx.rotate((rotate * Math.PI) / 180)
  ctx.drawImage(bmp, -w / 2, -h / 2, w, h)
  bmp.close()
  return { blob: await canvasToBlob(c, quality), width: c.width, height: c.height }
}

/** Tayyor rasmni yana burish (soat mili bo'yicha) */
export async function rotateImage(src: Blob, deg: 90 | 180 | 270): Promise<PreparedImage> {
  return prepareImage(src, 100000, deg, 0.9)
}
