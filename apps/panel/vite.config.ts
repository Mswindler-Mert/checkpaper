import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages siteyi /<repo-adi>/ altinda sunar.
export default defineConfig({
  base: '/checkpaper/',
  // Tek .env.local repo kokunde durur (panel ve arkaplan ortak kullanir).
  envDir: '../..',
  plugins: [react(), tailwindcss()],
})
