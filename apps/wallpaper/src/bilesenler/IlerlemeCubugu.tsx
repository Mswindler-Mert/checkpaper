import type { Sonuc, Yon } from '@checkpaper/core'

const RENK: Record<Sonuc, string> = {
  tam: 'bg-emerald-400',
  bronz: 'bg-amber-400',
  yok: 'bg-zinc-500',
}

/**
 * Dolgu `transform: scaleX` ile çizilir (GPU-dostu, yerleşim hesabı yok). `beklenenOran` verilirse
 * çubuğun üstünde "şu ana kadar burada olmalıydın" işareti çıkar.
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
    <div className="relative">
      <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className={`ilerleme-dolgu h-full w-full ${asim ? 'bg-red-400' : RENK[sonuc]}`}
          style={{ transform: `scaleX(${yuzde / 100})` }}
        />
      </div>
      {isaretGoster && sonuc !== 'tam' && (
        <span
          aria-hidden
          className="absolute -top-[0.2rem] -bottom-[0.2rem] w-[0.14rem] rounded-full bg-white/70"
          style={{ left: `${beklenenOran * 100}%` }}
        />
      )}
    </div>
  )
}
