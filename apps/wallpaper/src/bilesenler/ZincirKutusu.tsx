import type { DurumOzeti } from '@checkpaper/core'
import { memo, type CSSProperties } from 'react'

import { KutlamaKatmani } from './KutlamaKatmani.tsx'

export interface HalkaVerisi {
  hedefId: string
  renk: string
  oran: number
}

const EN_COK_HALKA = 6
const KALINLIK = 14

/** Zincir uzunluğu ortada; bugünkü her günlük hedef kendi renginde iç içe bir halka. */
export const ZincirKutusu = memo(function ZincirKutusu({
  ozet,
  halkalar,
  kutlaniyor,
  eloMetni,
  haftalikIpucu,
}: {
  ozet: DurumOzeti
  halkalar: HalkaVerisi[]
  kutlaniyor: boolean
  eloMetni?: string
  haftalikIpucu?: string | null
}) {
  const { zincir, haftaZinciri } = ozet
  const gosterilen = halkalar.slice(0, EN_COK_HALKA)
  const adim = gosterilen.length > 5 ? 19 : 22

  return (
    <li className="cam zincir-kutusu" style={{ '--parilti': '#818cf8' } as CSSProperties}>
      <div className="zincir-ust">
        <span className="unvan" data-unvan={zincir.unvan}>
          {zincir.unvan.toLocaleUpperCase('tr-TR')}
        </span>
        <div className="zincir-rozetler">
          {eloMetni && <span className="elo-rozeti">{eloMetni}</span>}
          {ozet.kalkanNotu && <span className="kalkan-notu">🛡 Kalkan kullanıldı</span>}
        </div>
      </div>

      <div className="halka-alani">
        <svg viewBox="0 0 360 360" className="halkalar">
          {gosterilen.map((h, i) => {
            const r = 160 - i * adim
            const cevre = 2 * Math.PI * r
            const ortak = {
              cx: 180,
              cy: 180,
              r,
              fill: 'none',
              stroke: h.renk,
              strokeLinecap: 'round' as const,
              strokeDasharray: cevre,
              strokeDashoffset: cevre * (1 - h.oran),
              transform: 'rotate(-90 180 180)',
            }
            return (
              <g key={h.hedefId}>
                <circle
                  cx={180}
                  cy={180}
                  r={r}
                  fill="none"
                  stroke={h.renk}
                  strokeOpacity={0.22}
                  strokeWidth={KALINLIK}
                />
                {h.oran > 0 && (
                  <>
                    <circle {...ortak} strokeWidth={KALINLIK + 8} strokeOpacity={0.22} />
                    <circle {...ortak} strokeWidth={KALINLIK} className="halka-dolgu" />
                  </>
                )}
              </g>
            )
          })}
        </svg>
        <div className="halka-merkez">
          <b>{zincir.uzunluk}</b>
          <span>GÜN</span>
        </div>
      </div>

      <div className="zincir-alt">
        <span>🛡 {zincir.hak}/2 kalkan</span>
        <span>hafta zinciri {haftaZinciri.uzunluk}</span>
        <span>sıradaki: {zincir.sonraki}</span>
      </div>
      {haftalikIpucu && <p className="haftalik-ipucu">{haftalikIpucu}</p>}
      {kutlaniyor && <KutlamaKatmani />}
    </li>
  )
})
