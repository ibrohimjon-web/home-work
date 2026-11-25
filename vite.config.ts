import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  build: { chunkSizeWarningLimit: 1200 },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    // Loyiha OneDrive ichida: Rolldown resolver'i realpath qilganda node_modules'ni topa olmay qoladi.
    // Symlink ishlatmaymiz, shuning uchun yo'llarni o'zgartirmasdan qoldiramiz.
    preserveSymlinks: true,
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'HomeWork English — uy vazifalari',
        short_name: 'HomeWork',
        description: "Ingliz tili uy vazifalarini saqlash, takrorlash va mashq qilish",
        lang: 'uz',
        theme_color: '#4f46e5',
        background_color: '#0b1020',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Faqat eksport uchun kerak bo'ladigan og'ir kutubxonalar oldindan keshlanmaydi —
        // birinchi ishlatilganda yuklanib, keyin runtime keshdan olinadi
        globIgnores: ['**/xlsx-*.js', '**/jspdf*.js', '**/pptxgen*.js', '**/html2canvas*.js', '**/purify*.js', '**/index.es-*.js'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.startsWith('/assets/'),
            handler: 'CacheFirst',
            options: { cacheName: 'assets-lazy', expiration: { maxEntries: 60 } },
          },
        ],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: '/index.html',
      },
    }),
  ],
})
