import { gunAnahtari, sonTarihCoz, type GunAnahtari } from '@checkpaper/core'
import { memo, type CSSProperties } from 'react'

import type { GorevOzetiSonucu } from '../veri/ozetOnbellek.ts'

const VARSAYILAN_EN_COK_SATIR = 5

/**
 * Bugünkü ve gecikmiş görevlerin salt okunur özeti (işaretleme panelde kalır).
 * Hiç görev yoksa kutu hiç çizilmez; hepsi bittiyse kutlama satırı gösterilir.
 */
export const GorevKutusu = memo(function GorevKutusu({
  ozet,
  bugun,
  saatDilimi,
  gunBaslangici,
  enCokSatir = VARSAYILAN_EN_COK_SATIR,
}: {
  ozet: GorevOzetiSonucu
  bugun: GunAnahtari
  saatDilimi: string
  gunBaslangici: string
  enCokSatir?: number
}) {
  if (ozet.acik.length === 0 && ozet.bugunToplam === 0) {
    return null
  }

  const satirLimiti = Math.max(1, enCokSatir)
  const gosterilen = ozet.acik.slice(0, satirLimiti)
  const kalan = ozet.acik.length - gosterilen.length

  return (
    <section
      className="cam gorev-kutusu kart-giris"
      style={{ '--parilti': '#38bdf8' } as CSSProperties}
      aria-label="Bugün yapılacaklar"
    >
      <div className="gorev-ust">
        <h2 className="gorev-baslik-ust">Bugün yapılacaklar</h2>
        {ozet.bugunToplam > 0 && (
          <span className="gorev-sayac">
            {ozet.bugunBiten}/{ozet.bugunToplam}
          </span>
        )}
      </div>

      {ozet.acik.length === 0 ? (
        <p className="gorev-tamam">Bugünkü görevler tamam</p>
      ) : (
        <ul className="gorev-liste">
          {gosterilen.map(({ gorev, geciken }) => {
            const isAdi = gorev.isAdi.trim()
            const sonTarih =
              gorev.sonTarihMs !== null ? sonTarihCoz(gorev.sonTarihMs, saatDilimi) : null
            // Gün, görevin listeye girdiği günle aynı sınırdan hesaplanır: 00:30 hâlâ bu gecedir.
            const saat =
              sonTarih &&
              gunAnahtari(new Date(gorev.sonTarihMs!), gunBaslangici, saatDilimi) <= bugun
                ? sonTarih.saat
                : null

            return (
              <li key={gorev.id} className="gorev-satir">
                <span className="gorev-satir-ana">
                  <span className="gorev-satir-baslik">{gorev.baslik}</span>
                  {isAdi !== '' && <span className="gorev-is">{isAdi}</span>}
                </span>
                {(saat !== null || geciken) && (
                  <span className="gorev-satir-ek">
                    {saat !== null && <span className="gorev-saat">{saat}</span>}
                    {geciken && <span className="gorev-gecikti">Gecikti</span>}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {kalan > 0 && <p className="gorev-fazla">+{kalan} görev daha</p>}
    </section>
  )
})
