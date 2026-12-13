import type { CSSProperties } from 'react'

const PARCA_SAYISI = 9

/** Parçacıkların dağılım yönleri sabit hesaplanır; render sırasında rastgelelik yoktur. */
const PARCALAR = Array.from({ length: PARCA_SAYISI }, (_, i) => {
  const aci = Math.PI * (0.55 + (i / (PARCA_SAYISI - 1)) * 0.9)
  const uzaklik = 2.4 + (i % 3) * 0.9
  return {
    dx: `${(Math.cos(aci) * uzaklik).toFixed(2)}rem`,
    dy: `${(-Math.sin(aci) * uzaklik * 0.7 + (i % 2 === 0 ? 0.3 : -0.3)).toFixed(2)}rem`,
  }
})

/** Tamamlanan kartın üstünde bir kez oynayan hafif kutlama (yalnızca transform/opacity). */
export function KutlamaKatmani() {
  return (
    <span aria-hidden className="kutlama-katman">
      <span className="kutlama-parlama" />
      {PARCALAR.map((p, i) => (
        <i
          key={i}
          className="kutlama-parca"
          style={{ '--dx': p.dx, '--dy': p.dy } as CSSProperties}
        />
      ))}
    </span>
  )
}
