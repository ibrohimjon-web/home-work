// public/logo.svg dan favicon va PWA ikonkalarini yaratadi: npm run icons
import sharp from 'sharp'
import { readFile, copyFile, mkdir } from 'node:fs/promises'

const svg = await readFile('public/logo.svg')
await mkdir('public/icons', { recursive: true })
await copyFile('public/logo.svg', 'public/favicon.svg')

for (const size of [192, 512]) {
  await sharp(svg, { density: 300 }).resize(size, size).png().toFile(`public/icons/icon-${size}.png`)
}
await sharp(svg, { density: 300 }).resize(180, 180).png().toFile('public/icons/apple-touch-icon.png')

// Maskable: to'liq fon + markazda kichraytirilgan logo (xavfsiz zona 80%)
const inner = await sharp(svg, { density: 300 }).resize(400, 400).png().toBuffer()
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#4f46e5' } })
  .composite([{ input: inner, gravity: 'center' }])
  .png()
  .toFile('public/icons/icon-maskable-512.png')

console.log('Ikonkalar yaratildi: public/icons/')
