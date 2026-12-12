import { useEffect, type ReactNode } from 'react'

export function Modal({
  acik,
  baslik,
  kapat,
  children,
}: {
  acik: boolean
  baslik: string
  kapat: () => void
  children: ReactNode
}) {
  useEffect(() => {
    if (!acik) return
    const tusDinle = (o: KeyboardEvent) => {
      if (o.key === 'Escape') kapat()
    }
    window.addEventListener('keydown', tusDinle)
    return () => window.removeEventListener('keydown', tusDinle)
  }, [acik, kapat])

  if (!acik) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={kapat}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={baslik}
        onClick={(o) => o.stopPropagation()}
        className="max-h-[90svh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-5 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-zinc-100">{baslik}</h2>
          <button
            type="button"
            onClick={kapat}
            aria-label="Kapat"
            className="rounded-lg px-2.5 py-1 text-sm text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
