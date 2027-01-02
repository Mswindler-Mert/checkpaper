import {
  kartDegeriBicimlendir,
  kartTamamlandiMi,
  metrikBilgisi,
  tempoEtiketi,
  type GunAnahtari,
  type Kart,
  type SiradakiAntrenmanMetni,
  type TempoSonucu,
} from '@checkpaper/core'
import { useState } from 'react'

import { IlerlemeCubugu } from './IlerlemeCubugu.tsx'
import { IsSatiri, Onay } from './IsSatiri.tsx'
import { esikMetni } from './gorevMetni.ts'
import { ManuelGiris } from './ManuelGiris.tsx'

const ANTRENMAN_METRIGI = 'antrenman_sayisi'
const sayi = (n: number) => n.toLocaleString('tr-TR')

/**
 * Bugün ekranındaki hedef: tek satır ve ince çubuk. Elle işaretlenen hedef pencereye dokununca biter;
 * ölçülen hedefte yanlış dokunuş ölçülen değeri ezmesin diye elle giriş satır açılınca çıkar.
 */
export function HedefSatiri({
  kart,
  gun,
  tempo,
  antrenman,
  isaretle,
  isaretiKaldir,
}: {
  kart: Kart
  gun: GunAnahtari
  tempo: TempoSonucu
  antrenman: SiradakiAntrenmanMetni | null
  isaretle: (deger: number, onceki: number | undefined) => void
  isaretiKaldir: () => void
}) {
  const [acik, setAcik] = useState(false)
  const bitti = kartTamamlandiMi(kart)
  const tik = metrikBilgisi(kart.metrik)?.birim === 'evet'
  const haftalik = kart.periyot === 'haftalik'
  const antrenmanMi = kart.metrik === ANTRENMAN_METRIGI
  const asim = kart.yon === 'en_cok' && kart.sonuc === 'yok' && kart.deger !== undefined

  const bugunkuDeger = haftalik ? kart.bugunkuKatki : kart.deger
  const bugunkuElle = haftalik ? kart.bugunManuel : kart.manuel
  const onceki = bugunkuElle ? bugunkuDeger : undefined

  let dokun: (() => void) | undefined
  if (tik && !haftalik) dokun = bitti ? isaretiKaldir : () => isaretle(1, onceki)
  else if (haftalik && (tik || antrenmanMi)) dokun = () => isaretle((bugunkuDeger ?? 0) + 1, onceki)

  const bilgiler = [
    haftalik ? 'Bu hafta' : null,
    antrenman ? `sırada ${antrenman.siradaki}` : null,
    !bitti && tempo.durum !== 'yolunda' ? tempoEtiketi(tempo.durum, kart.yon).toLowerCase() : null,
  ].filter((b) => b !== null)

  return (
    <li className="py-0.5">
      <IsSatiri
        onay={
          <Onay
            yanik={bitti}
            vurgu={asim}
            etiket={haftalik ? `${kart.baslik}: bugün bir tane daha` : kart.baslik}
            {...(dokun ? { onClick: dokun } : {})}
          />
        }
        baslik={kart.baslik}
        bitti={bitti}
        bilgi={bilgiler.join(' · ')}
        onClick={() => setAcik((a) => !a)}
        sag={
          tik && !haftalik ? null : (
            <span className={asim ? 'text-mercan-300' : ''}>
              {kartDegeriBicimlendir(kart)} / {esikMetni(kart.yon, kart.tamEsik, kart.birim)}
            </span>
          )
        }
      />
      {!(tik && !haftalik) && (
        <div className="pl-13">
          <IlerlemeCubugu
            deger={kart.deger}
            tamEsik={kart.tamEsik}
            bronzEsik={kart.bronzEsik}
            yon={kart.yon}
            sonuc={kart.sonuc}
            beklenenOran={tempo.beklenenOran}
          />
        </div>
      )}
      {acik && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 pb-2 pl-13">
          <span className="text-sm text-gece-400">
            {kart.bronzEsik !== null ? `Bronz ${sayi(kart.bronzEsik)} ${kart.birim}` : 'Elle gir'}
            {kart.acilisSayisi !== undefined ? ` · ${kart.acilisSayisi} açılış` : ''}
          </span>
          <ManuelGiris
            key={`${kart.hedefId}-${gun}-${bugunkuDeger ?? 'x'}-${bugunkuElle}`}
            hedefId={kart.hedefId}
            metrik={kart.metrik}
            periyot={kart.periyot}
            gun={gun}
            deger={bugunkuDeger}
            manuelMi={bugunkuElle}
            birim={kart.birim}
            acikBasla
          />
        </div>
      )}
    </li>
  )
}
