import { kartDegeriBicimlendir, type Kart } from '@checkpaper/core'
import type { CSSProperties } from 'react'

import { KutlamaKatmani } from './KutlamaKatmani.tsx'

/** Tamamlanan hedefler küçük, üstü çizili hapler olarak toplanır; açık hedeflere yer kalır. */
export function TamamlananlarKutusu({
  kartlar,
  renkler,
  kutlananlar,
}: {
  kartlar: Kart[]
  renkler: ReadonlyMap<string, string>
  kutlananlar: ReadonlySet<string>
}) {
  const kutlaniyor = kartlar.some((k) => kutlananlar.has(k.hedefId))
  return (
    <li className="cam tamamlananlar">
      {kartlar.map((k) => (
        <span
          key={k.hedefId}
          className="tamam-hap pop"
          data-bronz={k.sonuc === 'bronz'}
          style={{ '--renk': renkler.get(k.hedefId) } as CSSProperties}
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
