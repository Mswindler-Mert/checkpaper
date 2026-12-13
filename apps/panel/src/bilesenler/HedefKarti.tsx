import {
  kartDegeriBicimlendir,
  kartTamamlandiMi,
  tempoEtiketi,
  type GunAnahtari,
  type Kart,
  type SiradakiAntrenmanMetni,
  type TempoSonucu,
} from '@checkpaper/core'

import { IlerlemeCubugu } from './IlerlemeCubugu.tsx'
import { ManuelGiris } from './ManuelGiris.tsx'
import { sonucEtiketi } from './sonucEtiketi.ts'
import { TEMPO_STILI } from './tempoStili.ts'

const sayi = (n: number) => n.toLocaleString('tr-TR')

export function HedefKarti({
  kart,
  gun,
  gunKapandi,
  tempo = null,
  antrenman = null,
}: {
  kart: Kart
  gun: GunAnahtari
  gunKapandi: boolean
  /** Yalnızca bugünün kartı için verilir ("yolunda mısın"); geçmiş günlerde `null`. */
  tempo?: TempoSonucu | null
  /** Yalnızca antrenman hedefinde dolu: Push → Pull → Bacak sırasındaki sıradaki tür. */
  antrenman?: SiradakiAntrenmanMetni | null
}) {
  const etiket = sonucEtiketi(kart, gunKapandi)
  const ustuCizili = kartTamamlandiMi(kart)
  const tempoStili = tempo ? TEMPO_STILI[tempo.durum] : null
  const haftalik = kart.periyot === 'haftalik'
  const girisDegeri = haftalik ? kart.bugunkuKatki : kart.deger
  const girisManuel = haftalik ? kart.bugunManuel : kart.manuel
  const karsilastirma = kart.yon === 'en_az' ? '≥' : '≤'

  return (
    <li className="relative flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
      {tempoStili && (
        <span
          aria-hidden
          className={`absolute top-3 bottom-3 left-0 w-1 rounded-r-full ${tempoStili.serit}`}
        />
      )}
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
          {kart.acilisSayisi !== undefined && (
            <span className="text-xs text-zinc-500">{kart.acilisSayisi} açılış</span>
          )}
        </div>
        <span className="flex items-center gap-1.5">
          {tempo && tempoStili && !ustuCizili && (
            <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${tempoStili.etiket}`}>
              {tempoEtiketi(tempo.durum, kart.yon)}
            </span>
          )}
          <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${etiket.sinif}`}>
            {etiket.metin}
          </span>
        </span>
      </div>

      <IlerlemeCubugu
        deger={kart.deger}
        tamEsik={kart.tamEsik}
        bronzEsik={kart.bronzEsik}
        yon={kart.yon}
        sonuc={kart.sonuc}
        beklenenOran={tempo?.beklenenOran ?? null}
      />

      {antrenman && (
        <p className="text-sm text-zinc-300">
          Sıradaki antrenman: <b className="font-semibold text-sky-300">{antrenman.siradaki}</b>
          <span className="text-zinc-500"> · {antrenman.ayrinti}</span>
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-xs text-zinc-400">
          {kartDegeriBicimlendir(kart)} / {karsilastirma} {sayi(kart.tamEsik)} {kart.birim}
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
