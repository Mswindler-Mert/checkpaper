import { kartDegeriBicimlendir, type Kart } from '@checkpaper/core'
import type { CSSProperties } from 'react'

import type { MenuKonumu } from './IsaretMenusu.tsx'
import { KutlamaKatmani } from './KutlamaKatmani.tsx'

/** Tamamlanan hedefler küçük, üstü çizili hapler olarak toplanır; açık hedeflere yer kalır. */
export function TamamlananlarKutusu({
  kartlar,
  renkler,
  kutlananlar,
  onSec,
}: {
  kartlar: Kart[]
  renkler: ReadonlyMap<string, string>
  kutlananlar: ReadonlySet<string>
  onSec: (kart: Kart, konum: MenuKonumu) => void
}) {
  const kutlaniyor = kartlar.some((k) => kutlananlar.has(k.hedefId))
  return (
    <li className="cam tamamlananlar">
      {kartlar.map((k) => (
        <span
          key={k.hedefId}
          data-hedef-kart={k.hedefId}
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
        </span>
      ))}
      {kutlaniyor && <KutlamaKatmani />}
    </li>
  )
}
