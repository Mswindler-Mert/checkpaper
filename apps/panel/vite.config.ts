import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Panel Cloudflare Pages (*.pages.dev) uzerinde ayri origin'de kok dizinden sunulur.
export default defineConfig({
  base: '/',
  // Tek .env.local repo kokunde durur (panel ve arkaplan ortak kullanir).
  envDir: '../..',
  plugins: [react(), tailwindcss()],
})
