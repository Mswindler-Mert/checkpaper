import {
  gorevleriGrupla,
  haftaGorunumu,
  isAnahtari,
  isIlerlemeleri,
  islereGoreGrupla,
  kalanDakika,
  type Ayarlar,
  type Gorev,
  type GorevBolumu,
  type GunAnahtari,
  type IsGrubu,
  type IsIlerlemesi,
} from '@checkpaper/core'
import { useMemo, useState } from 'react'

import { GorevSatiri, IsKisimSatiri, KompaktHaftaSatiri } from '../bilesenler/GorevSatiri.tsx'
import { GorevPenceresi, type GorevTaslagi } from '../bilesenler/GorevPenceresi.tsx'
import { HataKutusu } from '../bilesenler/HataKutusu.tsx'
import { HizliEkle } from '../bilesenler/HizliEkle.tsx'
import { haftaGunuBasligi, sureMetni } from '../bilesenler/gorevMetni.ts'
import { useGeriAlinir } from '../kancalar/useGeriAlinir.ts'
import { useGorevler } from '../kancalar/useGorevler.ts'

export function GorevlerSayfasi({
  bugun,
  simdi,
  ayarlar,
}: {
  bugun: GunAnahtari
  simdi: Date
  ayarlar: Ayarlar
}) {
  const { sorgu: gorevlerSorgu, gorevler } = useGorevler()
  const islem = useGeriAlinir()
  const [taslak, setTaslak] = useState<GorevTaslagi | null>(null)

  const gruplar = useMemo(
    () => gorevleriGrupla(gorevler, bugun, simdi, ayarlar),
    [gorevler, bugun, simdi, ayarlar],
  )

  const hafta = useMemo(
    () => haftaGorunumu(gorevler, bugun, simdi, ayarlar),
    [gorevler, bugun, simdi, ayarlar],
  )

  const haftaTumGorevler = useMemo(
    () => [...hafta.gunler.flatMap((g) => g.gorevler), ...hafta.gunsuz],
    [hafta],
  )

  const isGruplari = useMemo(() => islereGoreGrupla(gorevler, ayarlar), [gorevler, ayarlar])
  const aktifIsler = useMemo(
    () => isGruplari.filter((grup) => grup.biten < grup.toplam),
    [isGruplari],
  )
  const bitmisIsler = useMemo(
    () => isGruplari.filter((grup) => grup.biten === grup.toplam),
    [isGruplari],
  )

  const sonraGorevler = useMemo(
    () => gruplar.sonra.filter((g) => isAnahtari(g.isAdi) === ''),
    [gruplar.sonra],
  )
  const bitenIssizGorevler = useMemo(
    () => gruplar.biten.filter((g) => isAnahtari(g.isAdi) === ''),
    [gruplar.biten],
  )
  const bitenTumGorevler = useMemo(
    () => [...bitenIssizGorevler, ...bitmisIsler.flatMap((g) => g.gorevler)],
    [bitenIssizGorevler, bitmisIsler],
  )

  const ilerlemeler = useMemo(() => isIlerlemeleri(gorevler), [gorevler])

  const mevcutIsAdlari = useMemo(() => {
    const gorulen = new Map<string, string>()
    for (const g of gorevler) {
      const anahtar = isAnahtari(g.isAdi)
      if (anahtar !== '' && !gorulen.has(anahtar)) {
        gorulen.set(anahtar, g.isAdi.trim())
      }
    }
    return [...gorulen.values()]
  }, [gorevler])

  const kisimEkleAc = (isAdi: string) =>
    setTaslak({ baslik: '', isAdi, plan: { gun: bugun, hafta: null } })
  const duzenlemeyiAc = (gorev: Gorev) => setTaslak({ gorev })

  function isaretiDegistir(id: string, yapildi: boolean) {
    const gorev = gorevler.find((g) => g.id === id)
    if (gorev) islem.gorevBitir(gorev, yapildi)
  }

  if (gorevlerSorgu.isPending) {
    return <p className="text-sm text-gece-400">Görevler yükleniyor…</p>
  }

  if (gorevlerSorgu.error) {
    return <HataKutusu hata={gorevlerSorgu.error} tekrarDene={() => void gorevlerSorgu.refetch()} />
  }

  return (
    <section className="flex flex-col gap-5">
      <div className="rounded-2xl bg-gece-900 p-4">
        <HizliEkle
          bugun={bugun}
          ayarlar={ayarlar}
          dersler={mevcutIsAdlari}
          ayrintiliAc={(baslik, plan) =>
            setTaslak({ baslik, isAdi: '', plan: plan ?? { gun: bugun, hafta: null } })
          }
        />
      </div>

      <HataKutusu hata={islem.hata} />

      {gruplar.geciken.length > 0 && (
        <GorevBolumKutusu
          baslik="Gecikenler"
          bolum="geciken"
          gorevler={gruplar.geciken}
          bugun={bugun}
          simdi={simdi}
          saatDilimi={ayarlar.saatDilimi}
          ilerlemeler={ilerlemeler}
          gecikenVurgulu
          isaretiDegistir={isaretiDegistir}
          duzenle={duzenlemeyiAc}
        />
      )}

      <GorevBolumKutusu
        baslik="Bugün"
        bolum="bugun"
        gorevler={gruplar.bugun}
        bosMetni="Bugün için görev yok."
        bugun={bugun}
        simdi={simdi}
        saatDilimi={ayarlar.saatDilimi}
        ilerlemeler={ilerlemeler}
        isaretiDegistir={isaretiDegistir}
        duzenle={duzenlemeyiAc}
      />

      <div className="flex flex-col gap-3 rounded-2xl border border-gece-800/80 bg-gece-900 p-3.5 sm:p-4">
        <h2 className="text-sm font-semibold">
          <BolumBaslikIcerigi baslik="Bu hafta" gorevler={haftaTumGorevler} />
        </h2>

        {haftaTumGorevler.length === 0 ? (
          <p className="text-sm text-gece-500">Bu hafta için görev yok.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {hafta.gunler.map((gunGrubu) => (
              <div key={gunGrubu.gun} className="flex flex-col gap-1.5">
                <h3
                  className={`text-xs font-medium ${
                    gunGrubu.gun === bugun ? 'text-isik-300' : 'text-gece-400'
                  }`}
                >
                  {haftaGunuBasligi(gunGrubu.gun, bugun)}
                </h3>
                <ul className="flex flex-col gap-1.5">
                  {gunGrubu.gorevler.map((gorev) => (
                    <KompaktHaftaSatiri
                      key={`hafta-${gunGrubu.gun}-${gorev.id}`}
                      gorev={gorev}
                      satirGunu={gunGrubu.gun}
                      bugun={bugun}
                      simdi={simdi}
                      saatDilimi={ayarlar.saatDilimi}
                      isaretiDegistir={isaretiDegistir}
                      duzenle={duzenlemeyiAc}
                    />
                  ))}
                </ul>
              </div>
            ))}

            {hafta.gunsuz.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <h3 className="text-xs font-medium text-gece-400">Günü belli değil</h3>
                <GorevListesi
                  bolum="hafta"
                  gorevler={hafta.gunsuz}
                  bugun={bugun}
                  simdi={simdi}
                  saatDilimi={ayarlar.saatDilimi}
                  ilerlemeler={ilerlemeler}
                  isaretiDegistir={isaretiDegistir}
                  duzenle={duzenlemeyiAc}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {aktifIsler.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-gece-800/80 bg-gece-900 p-3.5 sm:p-4">
          <h2 className="text-sm font-semibold text-gece-200">İşler</h2>
          <div className="flex flex-col gap-3">
            {aktifIsler.map((grup) => (
              <IsGrubuKutusu
                key={grup.anahtar}
                grup={grup}
                bugun={bugun}
                simdi={simdi}
                saatDilimi={ayarlar.saatDilimi}
                isaretiDegistir={isaretiDegistir}
                duzenle={duzenlemeyiAc}
                kisimEkle={kisimEkleAc}
              />
            ))}
          </div>
        </div>
      )}

      {sonraGorevler.length > 0 && (
        <GorevBolumKutusu
          baslik="Sonra"
          bolum="sonra"
          gorevler={sonraGorevler}
          bugun={bugun}
          simdi={simdi}
          saatDilimi={ayarlar.saatDilimi}
          ilerlemeler={ilerlemeler}
          isaretiDegistir={isaretiDegistir}
          duzenle={duzenlemeyiAc}
        />
      )}

      {bitenTumGorevler.length > 0 && (
        <details className="rounded-2xl border border-gece-800/80 bg-gece-900 p-3.5 sm:p-4">
          <summary className="cursor-pointer select-none text-sm font-medium text-gece-400">
            <BolumBaslikIcerigi baslik="Bitenler" gorevler={bitenTumGorevler} />
          </summary>
          <div className="mt-3 flex flex-col gap-3">
            {bitmisIsler.map((grup) => (
              <IsGrubuKutusu
                key={`biten-is-${grup.anahtar}`}
                grup={grup}
                bugun={bugun}
                simdi={simdi}
                saatDilimi={ayarlar.saatDilimi}
                isaretiDegistir={isaretiDegistir}
                duzenle={duzenlemeyiAc}
                kisimEkle={kisimEkleAc}
              />
            ))}
            {bitenIssizGorevler.length > 0 && (
              <GorevListesi
                bolum="biten"
                gorevler={bitenIssizGorevler}
                bugun={bugun}
                simdi={simdi}
                saatDilimi={ayarlar.saatDilimi}
                ilerlemeler={ilerlemeler}
                isaretiDegistir={isaretiDegistir}
                duzenle={duzenlemeyiAc}
              />
            )}
          </div>
        </details>
      )}

      {taslak && (
        <GorevPenceresi
          taslak={taslak}
          isAdlari={mevcutIsAdlari}
          bugun={bugun}
          saatDilimi={ayarlar.saatDilimi}
          kapat={() => setTaslak(null)}
          sil={islem.gorevSil}
        />
      )}
    </section>
  )
}

function BolumBaslikIcerigi({
  baslik,
  gorevler,
  vurgulu = false,
}: {
  baslik: string
  gorevler: readonly Gorev[]
  vurgulu?: boolean
}) {
  const biten = gorevler.filter((g) => g.yapildiMs !== null).length
  const kalan = kalanDakika(gorevler)
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className={vurgulu ? 'text-mercan-300' : 'text-gece-200'}>{baslik}</span>
      <span className="font-mono text-xs text-gece-400">
        {biten}/{gorevler.length}
      </span>
      {kalan > 0 && <span className="text-xs text-gece-400">· yaklaşık {sureMetni(kalan)}</span>}
    </span>
  )
}

function GorevBolumKutusu({
  baslik,
  bolum,
  gorevler,
  bosMetni,
  bugun,
  simdi,
  saatDilimi,
  ilerlemeler,
  gecikenVurgulu = false,
  isaretiDegistir,
  duzenle,
}: {
  baslik: string
  bolum: GorevBolumu
  gorevler: readonly Gorev[]
  bosMetni?: string
  bugun: GunAnahtari
  simdi: Date
  saatDilimi: string
  ilerlemeler: ReadonlyMap<string, IsIlerlemesi>
  gecikenVurgulu?: boolean
  isaretiDegistir: (id: string, yapildi: boolean) => void
  duzenle: (gorev: Gorev) => void
}) {
  return (
    <div
      className={`flex flex-col gap-2.5 rounded-2xl border p-3.5 sm:p-4 ${
        gecikenVurgulu ? 'border-mercan-500/30 bg-mercan-950/20' : 'border-gece-800/80 bg-gece-900'
      }`}
    >
      <h2 className="text-sm font-semibold">
        <BolumBaslikIcerigi baslik={baslik} gorevler={gorevler} vurgulu={gecikenVurgulu} />
      </h2>

      {gorevler.length === 0 ? (
        bosMetni ? (
          <p className="text-sm text-gece-500">{bosMetni}</p>
        ) : null
      ) : (
        <GorevListesi
          bolum={bolum}
          gorevler={gorevler}
          bugun={bugun}
          simdi={simdi}
          saatDilimi={saatDilimi}
          ilerlemeler={ilerlemeler}
          isaretiDegistir={isaretiDegistir}
          duzenle={duzenle}
        />
      )}
    </div>
  )
}

function GorevListesi({
  bolum,
  gorevler,
  bugun,
  simdi,
  saatDilimi,
  ilerlemeler,
  isaretiDegistir,
  duzenle,
}: {
  bolum: GorevBolumu
  gorevler: readonly Gorev[]
  bugun: GunAnahtari
  simdi: Date
  saatDilimi: string
  ilerlemeler: ReadonlyMap<string, IsIlerlemesi>
  isaretiDegistir: (id: string, yapildi: boolean) => void
  duzenle: (gorev: Gorev) => void
}) {
  return (
    <ul className="flex flex-col gap-2">
      {gorevler.map((gorev) => (
        <GorevSatiri
          key={`${bolum}-${gorev.id}`}
          bolum={bolum}
          gorev={gorev}
          bugun={bugun}
          simdi={simdi}
          saatDilimi={saatDilimi}
          ilerlemeler={ilerlemeler}
          isaretiDegistir={isaretiDegistir}
          duzenle={duzenle}
        />
      ))}
    </ul>
  )
}

function IsGrubuKutusu({
  grup,
  bugun,
  simdi,
  saatDilimi,
  isaretiDegistir,
  duzenle,
  kisimEkle,
}: {
  grup: IsGrubu
  bugun: GunAnahtari
  simdi: Date
  saatDilimi: string
  isaretiDegistir: (id: string, yapildi: boolean) => void
  duzenle: (gorev: Gorev) => void
  kisimEkle: (isAdi: string) => void
}) {
  const kalan = kalanDakika(grup.gorevler)
  const yuzde = grup.toplam > 0 ? Math.round((grup.biten / grup.toplam) * 100) : 0

  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-gece-800 bg-gece-900 p-3 sm:p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h3 className="break-words text-sm font-semibold text-gece-100">{grup.ad}</h3>
          <span className="font-mono text-xs text-gece-400">
            {grup.biten}/{grup.toplam}
          </span>
          {kalan > 0 && (
            <span className="text-xs text-gece-400">· yaklaşık {sureMetni(kalan)}</span>
          )}
        </div>

        <button
          type="button"
          onClick={() => kisimEkle(grup.ad)}
          className="min-h-10 shrink-0 rounded-lg border border-gece-700 px-3 py-2 text-xs font-medium text-gece-200 hover:bg-gece-800"
        >
          + Kısım ekle
        </button>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-gece-800">
        <div
          className="h-full rounded-full bg-isik-500 transition-all"
          style={{ width: `${yuzde}%` }}
        />
      </div>

      <ul className="flex flex-col gap-2">
        {grup.gorevler.map((gorev) => (
          <IsKisimSatiri
            key={`is-${grup.anahtar}-${gorev.id}`}
            gorev={gorev}
            bugun={bugun}
            simdi={simdi}
            saatDilimi={saatDilimi}
            isaretiDegistir={isaretiDegistir}
            duzenle={duzenle}
          />
        ))}
      </ul>
    </div>
  )
}
