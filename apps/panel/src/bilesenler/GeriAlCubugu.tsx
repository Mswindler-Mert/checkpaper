import { useEffect } from 'react'

import { geriAlDeposu } from '../kancalar/geriAlDeposu.ts'
import { useGeriAlDurumu } from '../kancalar/useGorevler.ts'

/** Ekranın altında 5 saniye duran "bitti, geri al" çubuğu; sayfa değişse de kalır. */
export function GeriAlCubugu() {
  const { acik } = useGeriAlDurumu()

  useEffect(() => {
    const gizlenince = () => {
      if (document.visibilityState === 'hidden') geriAlDeposu.bitir()
    }
    document.addEventListener('visibilitychange', gizlenince)
    return () => document.removeEventListener('visibilitychange', gizlenince)
  }, [])

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 sm:bottom-8"
    >
      {acik && (
        <div
          key={acik.no}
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
