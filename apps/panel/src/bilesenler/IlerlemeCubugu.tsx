import type { Sonuc, Yon } from '@checkpaper/core'

const RENKLER: Record<Sonuc, string> = {
  tam: 'bg-emerald-500',
  bronz: 'bg-amber-500',
  yok: 'bg-zinc-600',
}

/** `en_az` hedeflerde tam eşiğe, `en_cok` hedeflerde limite (bronz varsa bronza) göre doluluk. */
export function IlerlemeCubugu({
  deger,
  tamEsik,
  bronzEsik,
  yon,
  sonuc,
}: {
  deger: number | undefined
  tamEsik: number
  bronzEsik: number | null
  yon: Yon
  sonuc: Sonuc
}) {
  const olcek = yon === 'en_az' ? tamEsik : Math.max(tamEsik, bronzEsik ?? tamEsik)
  const v = deger ?? 0
  const yuzde = olcek > 0 ? Math.min(100, (v / olcek) * 100) : v > 0 ? 100 : 0
  const asim = yon === 'en_cok' && sonuc === 'yok' && deger !== undefined
  const renk = asim ? 'bg-red-500' : RENKLER[sonuc]

  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(yuzde)}
      className="h-2 w-full overflow-hidden rounded-full bg-zinc-800"
    >
      <div
        className={`h-full rounded-full transition-all ${renk}`}
        style={{ width: `${yuzde}%` }}
      />
    </div>
  )
}
