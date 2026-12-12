import type { Kart } from '@checkpaper/core'

import { IlerlemeCubugu } from './IlerlemeCubugu.tsx'

const sayi = (n: number) => n.toLocaleString('tr-TR')

export function HedefKarti({ kart }: { kart: Kart }) {
  // Tam bir en_az hedef kesindir; en_cok hedefin üstü yalnızca gün kapanınca çizilir (kesin).
  const ustuCizili = kart.sonuc === 'tam' && (kart.kesin || kart.yon === 'en_az')
  const turuncu = kart.yon === 'en_cok' && kart.sonuc === 'bronz'
  const karsilastirma = kart.yon === 'en_az' ? '≥' : '≤'

  return (
    <li
      className={`flex flex-col gap-1.5 rounded-xl border bg-black/40 p-3 backdrop-blur ${
        turuncu ? 'border-amber-400/40' : 'border-white/10'
      }`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span
          className={`text-sm font-medium ${ustuCizili ? 'text-zinc-500 line-through' : 'text-zinc-100'}`}
        >
          {kart.baslik}
        </span>
        <span className="font-mono text-xs text-zinc-400">
          {kart.deger === undefined ? '—' : sayi(kart.deger)} / {karsilastirma} {sayi(kart.tamEsik)}{' '}
          {kart.birim}
        </span>
      </div>
      <IlerlemeCubugu
        deger={kart.deger}
        tamEsik={kart.tamEsik}
        bronzEsik={kart.bronzEsik}
        yon={kart.yon}
        sonuc={kart.sonuc}
      />
    </li>
  )
}
