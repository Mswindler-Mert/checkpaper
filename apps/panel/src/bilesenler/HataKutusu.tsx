import { hataMesajiCoz } from '../db/hatalar.ts'

export function HataKutusu({ hata, tekrarDene }: { hata: unknown; tekrarDene?: () => void }) {
  if (!hata) return null
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-mercan-500/30 bg-mercan-500/10 px-4 py-3 text-sm text-mercan-200"
    >
      <span>{hataMesajiCoz(hata)}</span>
      {tekrarDene && (
        <button
          type="button"
          onClick={tekrarDene}
          className="rounded-md border border-mercan-400/40 px-2.5 py-1 text-xs font-medium text-mercan-100 hover:bg-mercan-500/20"
        >
          Tekrar dene
        </button>
      )}
    </div>
  )
}
