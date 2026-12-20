import {
  kartDegeriBicimlendir,
  tempoEtiketi,
  type Kart,
  type SiradakiAntrenmanMetni,
  type TempoSonucu,
} from '@checkpaper/core'
import { memo, type CSSProperties } from 'react'

import { miktar } from '../gorunum.ts'
import { IlerlemeCubugu } from './IlerlemeCubugu.tsx'
import type { MenuKonumu } from './IsaretMenusu.tsx'
import { KutlamaKatmani } from './KutlamaKatmani.tsx'

const sayi = (n: number) => n.toLocaleString('tr-TR')

/** Açık (henüz tamamlanmamış) bir hedefin cam kutusu. Tamamlananlar `TamamlananlarKutusu`nda durur. */
export const HedefKarti = memo(function HedefKarti({
  kart,
  tempo,
  renk,
  antrenman,
  kutlaniyor,
  bekliyor,
  menuAcik,
  sira,
  onSec,
}: {
  kart: Kart
  tempo: TempoSonucu
  renk: string
  /** Yalnızca antrenman hedefinde dolu: Push → Pull → Bacak sırasındaki sıradaki tür. */
  antrenman: SiradakiAntrenmanMetni | null
  kutlaniyor: boolean
  bekliyor: boolean
  menuAcik: boolean
  sira: number
  onSec: (kart: Kart, konum: MenuKonumu) => void
}) {
  const haftalik = kart.periyot === 'haftalik'
  const deger = kart.deger ?? 0
  const asim = kart.yon === 'en_cok' && kart.deger !== undefined && deger > kart.tamEsik

  return (
    <li
      data-hedef-kart={kart.hedefId}
      data-bekliyor={bekliyor ? 'true' : undefined}
      aria-busy={bekliyor || undefined}
      aria-haspopup="dialog"
      aria-expanded={menuAcik}
      role="button"
      tabIndex={0}
      className="cam hedef-kutusu kart-giris hedef-etkilesim"
      style={{ '--renk': renk, '--parilti': renk, '--sira': sira } as CSSProperties}
      onClick={(e) => onSec(kart, e.currentTarget.getBoundingClientRect())}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSec(kart, e.currentTarget.getBoundingClientRect())
        }
      }}
    >
      <div className="hedef-ust">
        <span className="hedef-etiket">
          <i />
          <span className="truncate">{kart.baslik.toLocaleUpperCase('tr-TR')}</span>
          {kart.acilisSayisi !== undefined && (
            <span className="hedef-ek">{kart.acilisSayisi} açılış</span>
          )}
        </span>
        <span className="hedef-ust-sag">
          {bekliyor && <span className="bekliyor-etiket">Kaydediliyor</span>}
          <span className="tempo-hap" data-durum={tempo.durum}>
            {tempoEtiketi(tempo.durum, kart.yon)}
          </span>
        </span>
      </div>

      {kart.yon === 'en_az' ? (
        <p className="hedef-buyuk">
          {kartDegeriBicimlendir(kart)}
          <span>
            / {sayi(kart.tamEsik)} {kart.birim}
            {haftalik ? ' bu hafta' : ''}
          </span>
        </p>
      ) : (
        <p className="hedef-buyuk">
          {asim
            ? `+${miktar(deger - kart.tamEsik, kart.birim)}`
            : miktar(kart.tamEsik - deger, kart.birim)}
          <span>
            {asim ? 'aşım' : 'kalan'} · {kartDegeriBicimlendir(kart)} / {sayi(kart.tamEsik)}{' '}
            {kart.birim}
          </span>
        </p>
      )}

      <IlerlemeCubugu
        deger={kart.deger}
        tamEsik={kart.tamEsik}
        bronzEsik={kart.bronzEsik}
        yon={kart.yon}
        sonuc={kart.sonuc}
        beklenenOran={tempo.beklenenOran}
      />

      {antrenman && (
        <p className="hedef-not">
          Sıradaki: <b>{antrenman.siradaki}</b> · {antrenman.ayrinti}
        </p>
      )}
      {kutlaniyor && <KutlamaKatmani />}
    </li>
  )
})
