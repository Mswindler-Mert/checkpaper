import {
  kartDegeriBicimlendir,
  kartTamamlandiMi,
  tempoEtiketi,
  type Kart,
  type SiradakiAntrenmanMetni,
  type TempoSonucu,
} from '@checkpaper/core'
import type { CSSProperties } from 'react'

import { IlerlemeCubugu } from './IlerlemeCubugu.tsx'
import { KutlamaKatmani } from './KutlamaKatmani.tsx'
import { TEMPO_STILI } from './tempoStili.ts'

const sayi = (n: number) => n.toLocaleString('tr-TR')

export function HedefKarti({
  kart,
  tempo,
  antrenman,
  kutlaniyor,
  sira,
}: {
  kart: Kart
  tempo: TempoSonucu
  /** Yalnızca antrenman hedefinde dolu: Push → Pull → Bacak sırasındaki sıradaki tür. */
  antrenman: SiradakiAntrenmanMetni | null
  kutlaniyor: boolean
  sira: number
}) {
  // Tam bir en_az hedef kesindir; en_cok hedefin üstü yalnızca gün kapanınca çizilir (kesin).
  const ustuCizili = kartTamamlandiMi(kart)
  const karsilastirma = kart.yon === 'en_az' ? '≥' : '≤'
  const stil = TEMPO_STILI[tempo.durum]
  const altSatirVar = !ustuCizili || antrenman !== null

  return (
    <li
      className={`kart-giris relative flex flex-col gap-[0.4rem] rounded-xl border bg-black/55 py-[0.7rem] pr-[0.8rem] pl-[1rem] ${
        kart.yon === 'en_cok' && kart.sonuc === 'bronz' ? 'border-amber-400/40' : 'border-white/10'
      }`}
      style={{ '--sira': sira } as CSSProperties}
    >
      <span
        aria-hidden
        className={`absolute top-2 bottom-2 left-0 w-[0.22rem] rounded-r-full ${stil.serit}`}
      />
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex min-w-0 items-baseline gap-2">
          <span
            data-cizili={ustuCizili}
            className={`ustu-cizili truncate text-[1.05rem] font-medium ${
              ustuCizili ? 'text-zinc-500' : 'text-zinc-100'
            }`}
          >
            {kart.baslik}
          </span>
          {kart.acilisSayisi !== undefined && (
            <span className="shrink-0 text-[0.7rem] text-zinc-500">{kart.acilisSayisi} açılış</span>
          )}
        </span>
        <span className="shrink-0 font-mono text-[0.85rem] text-zinc-300">
          {kartDegeriBicimlendir(kart)} / {karsilastirma} {sayi(kart.tamEsik)} {kart.birim}
        </span>
      </div>
      <IlerlemeCubugu
        deger={kart.deger}
        tamEsik={kart.tamEsik}
        bronzEsik={kart.bronzEsik}
        yon={kart.yon}
        sonuc={kart.sonuc}
        beklenenOran={tempo.beklenenOran}
      />
      {altSatirVar && (
        <div className="flex items-baseline justify-between gap-3 text-[0.78rem] leading-tight">
          {ustuCizili ? (
            <span />
          ) : (
            <span className={`font-medium ${stil.yazi}`}>
              {tempoEtiketi(tempo.durum, kart.yon)}
            </span>
          )}
          {antrenman && (
            <span className="text-zinc-300">
              Sıradaki: <b className="font-semibold text-sky-300">{antrenman.siradaki}</b>
              <span className="text-zinc-500"> · {antrenman.ayrinti}</span>
            </span>
          )}
        </div>
      )}
      {kutlaniyor && <KutlamaKatmani />}
    </li>
  )
}
