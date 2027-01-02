import type { Sonuc, Yon } from '@checkpaper/core'

const RENKLER: Record<Sonuc, string> = {
  tam: 'bg-isik-500',
  bronz: 'bg-bronz-500',
  yok: 'bg-gece-600',
}

/**
 * `en_az` hedeflerde tam eşiğe, `en_cok` hedeflerde limite (bronz varsa bronza) göre doluluk.
 * `beklenenOran` verilirse (bugünün `en_az` kartı) şu ana kadar beklenen ilerleme çubukta işaretlenir.
 */
export function IlerlemeCubugu({
  deger,
  tamEsik,
  bronzEsik,
  yon,
  sonuc,
  beklenenOran = null,
}: {
  deger: number | undefined
  tamEsik: number
  bronzEsik: number | null
  yon: Yon
  sonuc: Sonuc
  beklenenOran?: number | null
}) {
  const olcek = yon === 'en_az' ? tamEsik : Math.max(tamEsik, bronzEsik ?? tamEsik)
  const v = deger ?? 0
  const yuzde = olcek > 0 ? Math.min(100, (v / olcek) * 100) : v > 0 ? 100 : 0
  const asim = yon === 'en_cok' && sonuc === 'yok' && deger !== undefined
  // Limitin altında kalmak "bitti" değildir: sarı yerine yolunda yeşili.
  const renk = asim
    ? 'bg-mercan-500'
    : yon === 'en_cok' && sonuc === 'tam'
      ? 'bg-yesil-500'
      : RENKLER[sonuc]
  const isaretGoster = beklenenOran !== null && beklenenOran > 0.02 && beklenenOran < 1

  return (
    <div className="relative">
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(yuzde)}
        className="h-2 w-full overflow-hidden rounded-full bg-gece-800"
      >
        <div
          className={`ilerleme-dolgu h-full w-full ${renk}`}
          style={{ transform: `scaleX(${yuzde / 100})` }}
        />
      </div>
      {isaretGoster && sonuc !== 'tam' && (
        <span
          aria-hidden
          title="Şu ana kadar beklenen ilerleme"
          className="absolute -top-0.5 -bottom-0.5 w-0.5 rounded-full bg-gece-200/70"
          style={{ left: `${beklenenOran * 100}%` }}
        />
      )}
    </div>
  )
}
