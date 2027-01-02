import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { geriAlDeposu } from '../kancalar/geriAlDeposu.ts'
import { useGeriAlDurumu } from '../kancalar/useGorevler.ts'

/** Ekranın altında 5 saniye duran "bitti, geri al" çubuğu ve bekletilen yazma hatası; sayfa değişse de kalır. */
export function GeriAlCubugu() {
  const { acik, hata } = useGeriAlDurumu()
  const queryClient = useQueryClient()

  useEffect(() => {
    const gizlenince = () => {
      if (document.visibilityState === 'hidden') void geriAlDeposu.bitir()
    }
    document.addEventListener('visibilitychange', gizlenince)
    return () => document.removeEventListener('visibilitychange', gizlenince)
  }, [])

  // Bağlantı yokken eklenen iş yalnız bu sayfada bekler; kapatmadan önce tarayıcı sorsun.
  useEffect(() => {
    const kapanirken = (olay: BeforeUnloadEvent) => {
      if (queryClient.isMutating() > 0) olay.preventDefault()
    }
    window.addEventListener('beforeunload', kapanirken)
    return () => window.removeEventListener('beforeunload', kapanirken)
  }, [queryClient])

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2 px-4 sm:bottom-8">
      {hata && (
        <div
          key={hata.no}
          role="alert"
          className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-4 rounded-2xl border-2 border-mercan-500/40 bg-mercan-950 py-2 pr-2 pl-4 text-mercan-200 shadow-2xl"
        >
          <span className="min-w-0 truncate font-semibold">{hata.metin}</span>
          <button
            type="button"
            onClick={geriAlDeposu.hatayiKapat}
            className="min-h-11 shrink-0 rounded-xl border border-mercan-500/40 px-4 text-sm font-semibold text-mercan-100 hover:bg-mercan-500/20"
          >
            Kapat
          </button>
        </div>
      )}
      {acik && (
        <div
          key={acik.no}
          role="status"
          className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-4 rounded-2xl border-2 border-gece-700 bg-gece-950 py-2 pr-2 pl-4 shadow-2xl"
        >
          <span className="min-w-0 truncate font-semibold">{acik.metin}</span>
          <button
            type="button"
            onClick={geriAlDeposu.geriAl}
            className="dugme-isik min-h-11 shrink-0 rounded-xl px-5"
          >
            Geri al
          </button>
        </div>
      )}
    </div>
  )
}
