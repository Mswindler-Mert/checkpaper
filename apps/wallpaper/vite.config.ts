import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Lively yerel paketi: sayfa diskten (file://) acilabilir, bu yuzden tum JS ve CSS
// tek bir index.html icine gomulur ve yollar goreli tutulur.
export default defineConfig({
  base: './',
  envDir: '../..',
  plugins: [react(), tailwindcss(), viteSingleFile()],
})
