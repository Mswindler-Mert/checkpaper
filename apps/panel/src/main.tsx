import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './App.tsx'
import { DEMO } from './supabase.ts'
import './index.css'

// Kütüphane açılışta hep çevrimiçi sayar; gerçek durum verilmezse internetsiz açılış hatayla başlar.
onlineManager.setOnline(navigator.onLine)

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Açılmamış ekranın verisi de çevrimdışı kayıtta kalsın.
      gcTime: 86_400_000,
      refetchOnWindowFocus: true,
      retry: 1,
    },
  },
})

if (import.meta.env.PROD && !DEMO && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((hata: unknown) => {
      console.warn('Çevrimdışı açılış kurulamadı:', hata)
    })
  })
}

const kok = document.getElementById('root')
if (!kok) throw new Error('#root bulunamadı')

createRoot(kok).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
