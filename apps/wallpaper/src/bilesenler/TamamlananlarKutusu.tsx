import { kartDegeriBicimlendir, type Kart } from '@checkpaper/core'
import { memo, type CSSProperties } from 'react'

import type { MenuKonumu } from './IsaretMenusu.tsx'
import { KutlamaKatmani } from './KutlamaKatmani.tsx'

/** Tamamlanan hedefler küçük, üstü çizili haplar olarak toplanır; açık hedeflere yer kalır. */
export const TamamlananlarKutusu = memo(function TamamlananlarKutusu({
  kartlar,
  renkler,
  kutlananlar,
  bekleyenHedefler,
  acikHedefId,
  onSec,
}: {
  kartlar: Kart[]
  renkler: ReadonlyMap<string, string>
  kutlananlar: ReadonlySet<string>
  bekleyenHedefler: ReadonlySet<string>
  acikHedefId: string | null
  onSec: (kart: Kart, konum: MenuKonumu) => void
}) {
  const kutlaniyor = kartlar.some((k) => kutlananlar.has(k.hedefId))
  return (
    <li className="cam tamamlananlar">
      {kartlar.map((k) => {
        const bekliyor = bekleyenHedefler.has(k.hedefId)
        return (
          <span
            key={k.hedefId}
            data-hedef-kart={k.hedefId}
            data-bekliyor={bekliyor ? 'true' : undefined}
            aria-busy={bekliyor || undefined}
            aria-haspopup="dialog"
            aria-expanded={acikHedefId === k.hedefId}
            role="button"
            tabIndex={0}
            className="tamam-hap pop"
            data-bronz={k.sonuc === 'bronz'}
            style={{ '--renk': renkler.get(k.hedefId) } as CSSProperties}
            onClick={(e) => onSec(k, e.currentTarget.getBoundingClientRect())}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onSec(k, e.currentTarget.getBoundingClientRect())
              }
            }}
          >
            <span className="tamam-isaret">✓</span>
            <span data-cizili className="ustu-cizili">
              <b>{kartDegeriBicimlendir(k)}</b> {k.baslik}
            </span>
            {bekliyor && (
              <span className="tamam-bekliyor" aria-hidden="true">
                …
              </span>
            )}
          </span>
        )
      })}
      {kutlaniyor && <KutlamaKatmani />}
    </li>
  )
})
