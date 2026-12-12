import type { Sonuc, Yon } from '@checkpaper/core'

const RENK: Record<Sonuc, string> = {
  tam: 'bg-emerald-400',
  bronz: 'bg-amber-400',
  yok: 'bg-zinc-500',
}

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

  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
      <div
        className={`h-full rounded-full ${asim ? 'bg-red-400' : RENK[sonuc]}`}
        style={{ width: `${yuzde}%` }}
      />
    </div>
  )
}
