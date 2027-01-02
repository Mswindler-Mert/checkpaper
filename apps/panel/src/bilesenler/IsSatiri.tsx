import type { ReactNode } from 'react'

/** İş kutusu yerine pencere: bitince ışığı yanar. */
export function Pencere({
  yanik,
  etiket,
  onClick,
  vurgu = false,
}: {
  yanik: boolean
  etiket: string
  /** Yoksa yalnız gösterge (ör. kendiliğinden ölçülen hedef). */
  onClick?: () => void
  vurgu?: boolean
}) {
  // Dokunulamayan pencere boş çerçevedir: düğme sanılmasın.
  const renk = yanik
    ? 'bg-isik-500 text-murekkep'
    : onClick
      ? 'bg-gece-800 text-transparent group-hover:bg-gece-600'
      : 'border-2 border-gece-800 text-transparent'
  const kutu = (
    <span
      aria-hidden="true"
      className={`flex h-7 w-6 items-center justify-center rounded-[5px] text-base font-extrabold transition-colors duration-300 motion-reduce:transition-none ${renk} ${
        vurgu ? 'ring-2 ring-mercan-500' : ''
      }`}
    >
      ✓
    </span>
  )
  if (!onClick) {
    return <span className="flex size-11 shrink-0 items-center justify-center">{kutu}</span>
  }
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={yanik}
      aria-label={etiket}
      onClick={onClick}
      className="group flex size-11 shrink-0 items-center justify-center rounded-xl"
    >
      {kutu}
    </button>
  )
}

/** Bugün listesinin satırı: pencere, başlık, altında kısa bilgi, sağda tek değer. */
export function IsSatiri({
  pencere,
  baslik,
  bitti = false,
  bilgi,
  sag,
  onClick,
}: {
  pencere: ReactNode
  baslik: string
  bitti?: boolean
  bilgi?: ReactNode
  sag?: ReactNode
  onClick?: () => void
}) {
  const yazi = (
    <>
      <span
        className={`block break-words text-lg leading-snug font-semibold ${
          bitti ? 'text-gece-500 line-through' : 'text-gece-100'
        }`}
      >
        {baslik}
      </span>
      {bilgi && <span className="block text-sm text-gece-400">{bilgi}</span>}
    </>
  )
  return (
    <div className="flex min-h-14 items-center gap-2">
      {pencere}
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          className="min-w-0 flex-1 rounded-lg py-1.5 text-left"
        >
          {yazi}
        </button>
      ) : (
        <div className="min-w-0 flex-1 py-1.5">{yazi}</div>
      )}
      {sag && <div className="shrink-0 text-right text-sm font-semibold text-gece-300">{sag}</div>}
    </div>
  )
}
