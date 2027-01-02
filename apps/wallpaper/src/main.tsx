import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './App.tsx'
import './index.css'
import './sehir.css'
import './lively.ts'

const kok = document.getElementById('root')
if (!kok) throw new Error('#root bulunamadı')

createRoot(kok).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
