import type { GunAnahtari, Kart } from '@checkpaper/core'

import { IlerlemeCubugu } from './IlerlemeCubugu.tsx'
import { ManuelGiris } from './ManuelGiris.tsx'
import { sonucEtiketi } from './sonucEtiketi.ts'

const sayi = (n: number) => n.toLocaleString('tr-TR')

export function HedefKarti({
  kart,
  gun,
  gunKapandi,
}: {
  kart: Kart
  gun: GunAnahtari
  gunKapandi: boolean
}) {
  const etiket = sonucEtiketi(kart, gunKapandi)
  const ustuCizili = kart.sonuc === 'tam' && (kart.kesin || kart.yon === 'en_az')
  const haftalik = kart.periyot === 'haftalik'
  const girisDegeri = haftalik ? kart.bugunkuKatki : kart.deger
  const girisManuel = haftalik ? kart.bugunManuel : kart.manuel
  const karsilastirma = kart.yon === 'en_az' ? '≥' : '≤'

  return (
    <li className="flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`font-medium ${ustuCizili ? 'text-zinc-500 line-through' : 'text-zinc-100'}`}
          >
            {kart.baslik}
          </span>
          {kart.manuel && (
            <span className="rounded-md bg-zinc-800 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-zinc-400">
              manuel
            </span>
          )}
        </div>
        <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${etiket.sinif}`}>
          {etiket.metin}
        </span>
      </div>

      <IlerlemeCubugu
        deger={kart.deger}
        tamEsik={kart.tamEsik}
        bronzEsik={kart.bronzEsik}
        yon={kart.yon}
        sonuc={kart.sonuc}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-xs text-zinc-400">
          {kart.deger === undefined ? '—' : sayi(kart.deger)} / {karsilastirma} {sayi(kart.tamEsik)}{' '}
          {kart.birim}
          {kart.bronzEsik !== null ? ` (bronz ${sayi(kart.bronzEsik)})` : ''}
          {haftalik ? ' · bu hafta' : ''}
        </p>
        <ManuelGiris
          key={`${kart.hedefId}-${gun}-${girisDegeri ?? 'x'}-${girisManuel}`}
          hedefId={kart.hedefId}
          metrik={kart.metrik}
          periyot={kart.periyot}
          gun={gun}
          deger={girisDegeri}
          manuelMi={girisManuel}
          birim={kart.birim}
        />
      </div>
    </li>
  )
}
