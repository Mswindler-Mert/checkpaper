import type { Sonuc, Yon } from '@checkpaper/core'

/**
 * Hedef rengiyle parlayan ince ray. Dolgu `transform: scaleX` ile çizilir (GPU-dostu, yerleşim hesabı
 * yok). `beklenenOran` verilirse "şu ana kadar burada olmalıydın" işareti çıkar.
 */
export function IlerlemeCubugu({
  deger,
  tamEsik,
  bronzEsik,
  yon,
  sonuc,
  beklenenOran,
}: {
  deger: number | undefined
  tamEsik: number
  bronzEsik: number | null
  yon: Yon
  sonuc: Sonuc
  beklenenOran: number | null
}) {
  const olcek = yon === 'en_az' ? tamEsik : Math.max(tamEsik, bronzEsik ?? tamEsik)
  const v = deger ?? 0
  const yuzde = olcek > 0 ? Math.min(100, (v / olcek) * 100) : v > 0 ? 100 : 0
  const asim = yon === 'en_cok' && sonuc === 'yok' && deger !== undefined
  const isaretGoster = beklenenOran !== null && beklenenOran > 0.02 && beklenenOran < 1

  return (
    <div className="ray">
      <div className="ray-ic">
        <div
          className={`ilerleme-dolgu ray-dolgu ${asim ? 'asim' : ''}`}
          style={{ transform: `scaleX(${yuzde / 100})` }}
        />
      </div>
      {isaretGoster && sonuc !== 'tam' && (
        <span aria-hidden className="ray-isaret" style={{ left: `${beklenenOran * 100}%` }} />
      )}
    </div>
  )
}
