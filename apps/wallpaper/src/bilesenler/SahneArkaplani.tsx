import { memo } from 'react'

import type { TemaKimligi } from '../tema.ts'
import { Sehir } from './Sehir.tsx'

/**
 * Temanın dekor katmanı: yıldızlar ve iki sıra dağ silüeti. Renkler `index.css`teki tema
 * değişkenlerinden gelir; tamamen statiktir (animasyon, filtre yok). Gece Şehri'nde dağların yerine şehir durur.
 */
export const SahneArkaplani = memo(function SahneArkaplani({ tema }: { tema: TemaKimligi }) {
  if (tema === 'sehir') {
    return (
      <div aria-hidden className="sahne-dekor">
        <div className="yildizlar" />
        <Sehir />
      </div>
    )
  }
  return (
    <div aria-hidden className="sahne-dekor">
      <div className="yildizlar" />
      <svg className="daglar" viewBox="0 0 1920 300" preserveAspectRatio="none">
        <defs>
          <linearGradient id="dag-gecis" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--dag-on-ust)' }} />
            <stop offset="1" style={{ stopColor: 'var(--dag-on-alt)' }} />
          </linearGradient>
        </defs>
        <path
          d="M0 210 L180 130 L320 190 L520 90 L700 180 L880 120 L1040 200 L1240 110 L1420 170 L1600 100 L1780 160 L1920 120 L1920 300 L0 300Z"
          style={{ fill: 'var(--dag-arka)' }}
          opacity="0.7"
        />
        <path
          d="M0 250 L220 180 L420 240 L640 170 L860 235 L1100 175 L1320 240 L1540 185 L1760 230 L1920 200 L1920 300 L0 300Z"
          fill="url(#dag-gecis)"
        />
      </svg>
    </div>
  )
})
