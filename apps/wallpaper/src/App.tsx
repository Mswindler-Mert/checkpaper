import {
  derslerOzeti,
  haftalikOzetHesapla,
  haftalikPlanHesapla,
  hayatEloHesapla,
  kartTamamlandiMi,
  siradakiAntrenmanMetni,
  tempoHesapla,
  type DurumOzeti,
  type Girdi,
  type Kart,
} from '@checkpaper/core'
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'

import { DersPanosu } from './bilesenler/DersPanosu.tsx'
import { DurumSatiri } from './bilesenler/DurumSatiri.tsx'
import { baglantiHatasiBasligi, sonrakiDenemeMetni } from './bilesenler/durumMetni.ts'
import { GorevKutusu } from './bilesenler/GorevKutusu.tsx'
import { HaftaSeridi } from './bilesenler/HaftaSeridi.tsx'
import { HedefKarti } from './bilesenler/HedefKarti.tsx'
import { IsaretMenusu, type MenuKonumu } from './bilesenler/IsaretMenusu.tsx'
import { SaatBlogu } from './bilesenler/SaatBlogu.tsx'
import { SahneArkaplani } from './bilesenler/SahneArkaplani.tsx'
import { TamamlananlarKutusu } from './bilesenler/TamamlananlarKutusu.tsx'
import { YillikIzgara } from './bilesenler/YillikIzgara.tsx'
import { ZincirKutusu } from './bilesenler/ZincirKutusu.tsx'
import {
  bentoYogunMu,
  eloRozetMetni,
  haftalikKritikIpucu,
  halkaOrani,
  odakSec,
  type KartTempo,
} from './gorunum.ts'
import { useKutlama } from './kutlama/useKutlama.ts'
import { livelyAyarlariniAl, livelyAyarlariniDinle } from './lively.ts'
import { temaPaleti } from './tema.ts'
import type { IsaretSonucu } from './veri/istemci.ts'
import { isaretHataMesaji, tekrarDenenebilirMi } from './veri/iyimserIsaret.ts'
import { ozetAl, gorevOzetiAl } from './veri/ozetOnbellek.ts'
import { useArkaplanVerisi, type IsaretIstegi } from './veri/useArkaplanVerisi.ts'
import { useDakikaDamgasi } from './veri/zamanlayici.ts'

/** Antrenman hedefi (haftalık ya da günlük) sıradaki Push/Pull/Bacak bilgisini taşır. */
const ANTRENMAN_METRIGI = 'antrenman_sayisi'

/**
 * 1366×768 gibi kısa ekranlarda görev kutusu saat bloğunu sıkıştırmasın diye daha az satır gösterir.
 * Gece Şehri'nde sol alan şehrin üstünde durduğundan daha da kısadır.
 */
function gorevSatirLimitiSec(yukseklik: number, tema: string): number {
  if (yukseklik >= 840) return 5
  return tema === 'sehir' && yukseklik < 800 ? 2 : 3
}

/** Ders panosu açıkken görev kutusu ancak bu kadar ders varken sığar, o zaman da kısa çizilir. */
const GOREVLI_DERS_EN_COK = 4
const DERS_PANOSUNDA_GOREV = 2

export function App() {
  // Lively kayıtlı ayarları sayfa açılırken bir kez yollar; abonelikten önce gelen de okunur.
  const ayarlar = useSyncExternalStore(livelyAyarlariniDinle, livelyAyarlariniAl)
  const [yukseklik, setYukseklik] = useState(() => window.innerHeight)
  const gorevSatirLimiti = gorevSatirLimitiSec(yukseklik, ayarlar.tema)
  const simdi = useDakikaDamgasi()
  const palet = temaPaleti(ayarlar.tema)

  useEffect(() => {
    const guncelle = () => setYukseklik(window.innerHeight)
    window.addEventListener('resize', guncelle)
    return () => window.removeEventListener('resize', guncelle)
  }, [])

  const {
    durum,
    girdi,
    gorevler,
    alindi,
    saatSapmasi,
    baglantiHatasi,
    sonrakiDeneme,
    yenileniyor,
    bekleyenHedefler,
    geriAlmaHatasi,
    geriAlmaHatasiniKapat,
    simdiYenile,
    isaretle,
  } = useArkaplanVerisi(ayarlar)

  const yenile = useCallback(() => {
    void simdiYenile()
  }, [simdiYenile])

  const ozet = useMemo(() => (girdi ? ozetAl(girdi, simdi) : null), [girdi, simdi])

  const gorevlerOzeti = useMemo(
    () => (girdi && ozet ? gorevOzetiAl(gorevler, ozet.bugun, simdi, girdi.ayarlar) : null),
    [gorevler, girdi, ozet, simdi],
  )

  const kartlar = useMemo<KartTempo[] | null>(() => {
    if (!ozet || !girdi) return null
    const zaman = new Date(simdi)
    return [...ozet.gunlukKartlar, ...ozet.haftalikKartlar]
      .filter((k) => k.arkaplandaGoster)
      .map((kart) => ({ kart, tempo: tempoHesapla(kart, zaman, girdi.ayarlar, ozet.bugun) }))
  }, [ozet, girdi, simdi])

  const odak = useMemo(
    () => (kartlar ? odakSec(kartlar.filter((o) => o.kart.periyot === 'gunluk')) : null),
    [kartlar],
  )

  // Tarihi gelmemiş ders kalmayınca (finaller bitince) saat bloğu kendiliğinden geri döner.
  const dersler = useMemo(() => {
    if (!girdi?.dersler?.length) return null
    const o = derslerOzeti(girdi.dersler, simdi, girdi.ayarlar.saatDilimi, girdi.dersKapasiteDk)
    return o.ilkGun ? o : null
  }, [girdi, simdi])

  // Ders panosu uzunken görev kutusu üstten taşar; o zaman yalnız ders panosu kalır.
  const gorevYeriVar = !dersler || dersler.aktif.length <= GOREVLI_DERS_EN_COK

  const cevrimdisiSayac =
    !girdi && durum === 'cevrimdisi' && !yenileniyor
      ? sonrakiDenemeMetni(sonrakiDeneme, simdi)
      : null

  // Sahne: solda saat + "şimdi" satırı, sağda cam kutular. Ölçüler rem tabanlı; kök boyut
  // `index.css`te ekrana göre ölçeklenir. Alt pay Windows görev çubuğunu korur.
  return (
    <main
      className="sahne"
      data-tema={ayarlar.tema}
      data-dersli={dersler !== null}
      data-panolu={kartlar !== null}
    >
      <SahneArkaplani tema={ayarlar.tema} />
      <div className="sol-alan">
        {ayarlar.gorevleriGoster && gorevlerOzeti && ozet && girdi && gorevYeriVar && (
          <GorevKutusu
            ozet={gorevlerOzeti}
            bugun={ozet.bugun}
            saatDilimi={girdi.ayarlar.saatDilimi}
            gunBaslangici={girdi.ayarlar.gunBaslangici}
            enCokSatir={dersler ? DERS_PANOSUNDA_GOREV : gorevSatirLimiti}
          />
        )}
        {dersler && girdi ? (
          <DersPanosu ozet={dersler} saatDilimi={girdi.ayarlar.saatDilimi} palet={palet} />
        ) : (
          <SaatBlogu simdi={simdi} odak={odak} />
        )}
        <DurumSatiri
          durum={durum}
          alindi={alindi}
          simdi={simdi}
          saatSapmasi={saatSapmasi}
          baglantiHatasi={baglantiHatasi}
          sonrakiDeneme={sonrakiDeneme}
          yenileniyor={yenileniyor}
          onYenile={yenile}
        />
      </div>

      {girdi && ozet && kartlar && (
        <Pano
          girdi={girdi}
          ozet={ozet}
          kartlar={kartlar}
          palet={palet}
          bekleyenHedefler={bekleyenHedefler}
          iptalHedefId={geriAlmaHatasi?.hedefId ?? null}
          geriAlmaId={geriAlmaHatasi?.id ?? null}
          isaretle={isaretle}
        />
      )}

      {!girdi && durum === 'cevrimdisi' && (
        <div className="sag-alan">
          <section className="cam cevrimdisi-pano" role="status">
            <div className="cevrimdisi-baslik">
              <span aria-hidden className="durum-nokta" data-ton="amber" />
              <h2>{baglantiHatasiBasligi(baglantiHatasi, false)}</h2>
            </div>
            <p className="cevrimdisi-aciklama">
              Henüz yerel önbellekte kayıtlı veri yok. Bağlantı kurulduğunda hedeflerin ve zincirin
              kendiliğinden yüklenecek.
            </p>
            <div className="cevrimdisi-alt">
              <button type="button" disabled={yenileniyor} className="durum-dugme" onClick={yenile}>
                {yenileniyor ? 'Yenileniyor…' : 'Tekrar dene'}
              </button>
              {cevrimdisiSayac && <span className="cevrimdisi-sayac">{cevrimdisiSayac}</span>}
            </div>
          </section>
        </div>
      )}

      {geriAlmaHatasi && (
        <div key={geriAlmaHatasi.id} role="alert" className="cam geri-alma-bildirim">
          <span aria-hidden className="durum-nokta" data-ton="rose" />
          <p className="geri-alma-metin">
            {isaretHataMesaji(geriAlmaHatasi.neden, geriAlmaHatasi.hedefBaslik)}
          </p>
          <div className="geri-alma-eylemler">
            {tekrarDenenebilirMi(geriAlmaHatasi.neden) && (
              <button
                type="button"
                className="geri-alma-dugme"
                onClick={() => {
                  const istek: IsaretIstegi = {
                    hedefId: geriAlmaHatasi.hedefId,
                    hedefBaslik: geriAlmaHatasi.hedefBaslik,
                    isaretler: geriAlmaHatasi.isaretler,
                  }
                  geriAlmaHatasiniKapat()
                  void isaretle(istek)
                }}
              >
                Tekrar dene
              </button>
            )}
            <button
              type="button"
              aria-label="Kapat"
              title="Kapat"
              className="geri-alma-kapat"
              onClick={geriAlmaHatasiniKapat}
            >
              ×
            </button>
          </div>
        </div>
      )}
    </main>
  )
}

function Pano({
  girdi,
  ozet,
  kartlar,
  palet,
  bekleyenHedefler,
  iptalHedefId,
  geriAlmaId,
  isaretle,
}: {
  girdi: Girdi
  ozet: DurumOzeti
  kartlar: KartTempo[]
  palet: readonly string[]
  bekleyenHedefler: ReadonlySet<string>
  iptalHedefId: string | null
  geriAlmaId: number | null
  isaretle: (istek: IsaretIstegi) => Promise<IsaretSonucu>
}) {
  const [acikMenu, setAcikMenu] = useState<{ kart: Kart; konum: MenuKonumu } | null>(null)
  const kutlama = useKutlama(ozet, iptalHedefId, geriAlmaId)

  const antrenman = useMemo(
    () => siradakiAntrenmanMetni(ozet.siradakiAntrenman, ozet.bugun),
    [ozet],
  )
  const hafta = useMemo(
    () => haftalikOzetHesapla(girdi, ozet.bugun, ozet.bugun),
    [girdi, ozet.bugun],
  )
  const eloMetni = useMemo(
    () => eloRozetMetni(hayatEloHesapla(girdi, ozet.bugun)),
    [girdi, ozet.bugun],
  )
  const haftalikIpucu = useMemo(
    () => haftalikKritikIpucu(haftalikPlanHesapla(girdi, ozet.bugun)),
    [girdi, ozet.bugun],
  )

  const gorunenKartlar = useMemo(
    () => [...ozet.gunlukKartlar, ...ozet.haftalikKartlar].filter((k) => k.arkaplandaGoster),
    [ozet],
  )

  const renkler = useMemo(
    () => new Map(gorunenKartlar.map((k, i) => [k.hedefId, palet[i % palet.length]!])),
    [gorunenKartlar, palet],
  )

  const halkalar = useMemo(
    () =>
      gorunenKartlar
        .filter((k) => k.periyot === 'gunluk')
        .map((k) => ({
          hedefId: k.hedefId,
          renk: renkler.get(k.hedefId)!,
          oran: halkaOrani(k),
        })),
    [gorunenKartlar, renkler],
  )

  const acik = useMemo(() => kartlar.filter((o) => !kartTamamlandiMi(o.kart)), [kartlar])
  const biten = useMemo(() => gorunenKartlar.filter((k) => kartTamamlandiMi(k)), [gorunenKartlar])

  const kartSec = useCallback((kart: Kart, konum: MenuKonumu) => {
    setAcikMenu((onceki) => (onceki?.kart.hedefId === kart.hedefId ? null : { kart, konum }))
  }, [])

  const menuKapat = useCallback(() => {
    setAcikMenu(null)
  }, [])

  const menuKart = acikMenu
    ? gorunenKartlar.find((k) => k.hedefId === acikMenu.kart.hedefId)
    : undefined
  const acikBitenHedefId =
    menuKart && biten.some((k) => k.hedefId === menuKart.hedefId) ? menuKart.hedefId : null

  return (
    <div className="sag-alan">
      <ul className="bento" data-yogun={bentoYogunMu(acik.length, biten.length)}>
        <ZincirKutusu
          ozet={ozet}
          halkalar={halkalar}
          kutlaniyor={kutlama.gun}
          eloMetni={eloMetni}
          haftalikIpucu={haftalikIpucu}
        />
        {kartlar.length === 0 && (
          <li className="cam hedef-kutusu bos-not">Hedef yok. Panelden bir hedef ekle.</li>
        )}
        {acik.map(({ kart, tempo }, i) => (
          <HedefKarti
            key={kart.hedefId}
            kart={kart}
            tempo={tempo}
            renk={renkler.get(kart.hedefId)!}
            antrenman={kart.metrik === ANTRENMAN_METRIGI ? antrenman : null}
            kutlaniyor={kutlama.kartlar.has(kart.hedefId)}
            bekliyor={bekleyenHedefler.has(kart.hedefId)}
            menuAcik={menuKart?.hedefId === kart.hedefId}
            sira={i}
            onSec={kartSec}
          />
        ))}
        {biten.length > 0 && (
          <TamamlananlarKutusu
            kartlar={biten}
            renkler={renkler}
            kutlananlar={kutlama.kartlar}
            bekleyenHedefler={bekleyenHedefler}
            acikHedefId={acikBitenHedefId}
            onSec={kartSec}
          />
        )}
      </ul>
      <section className="cam alt-serit">
        <HaftaSeridi gunler={hafta.gunler} bugun={ozet.bugun} />
        <YillikIzgara ozet={ozet} />
      </section>
      {acikMenu && menuKart && (
        <IsaretMenusu
          key={menuKart.hedefId}
          kart={menuKart}
          bugun={ozet.bugun}
          renk={renkler.get(menuKart.hedefId) ?? '#a5b4fc'}
          konum={acikMenu.konum}
          bekliyor={bekleyenHedefler.has(menuKart.hedefId)}
          isaretle={isaretle}
          kapat={menuKapat}
        />
      )}
    </div>
  )
}
