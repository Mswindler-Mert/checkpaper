import {
  derslerOzeti,
  gorevleriGrupla,
  gorevOzeti,
  siradakiAntrenmanMetni,
  sonTarihCoz,
  tempoHesapla,
  type Ayarlar,
  type Ders,
  type DurumOzeti,
  type Gorev,
  type GunlukMetrik,
  type Kart,
} from '@checkpaper/core'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'

import { Gecikenler } from '../bilesenler/Gecikenler.tsx'
import { GorevPenceresi, type GorevTaslagi } from '../bilesenler/GorevPenceresi.tsx'
import { GorevSatiri } from '../bilesenler/GorevSatiri.tsx'
import { HataKutusu } from '../bilesenler/HataKutusu.tsx'
import { HedefSatiri } from '../bilesenler/HedefSatiri.tsx'
import { HizliEkle } from '../bilesenler/HizliEkle.tsx'
import { Isaret, IsSatiri, Katlanan } from '../bilesenler/IsSatiri.tsx'
import { isAdlariniTopla } from '../bilesenler/isAdlari.ts'
import { kalanGunMetni } from '../bilesenler/dersMetni.ts'
import { sonTarihMetni, sureMetni, tarihMetni } from '../bilesenler/gorevMetni.ts'
import { heatmapBagliMi } from '../bilesenler/odak.ts'
import { OdakDugmesi } from '../bilesenler/OdakDugmesi.tsx'
import { veriNabzi } from '../bilesenler/veriNabzi.ts'
import { cihazlariGetir, dersleriGetir, SORGU_ANAHTARLARI } from '../db/sorgular.ts'
import { useGeriAlinir } from '../kancalar/useGeriAlinir.ts'
import { useGorevler } from '../kancalar/useGorevler.ts'
import { useIsaretMutasyonlari } from '../kancalar/useIsaretMutasyonlari.ts'
import { Ay, HaftaSehri } from '../sehir/HaftaSehri.tsx'
import { gunIsi, haftaSehri, kalanMetni, seriMetni } from '../sehir/gunIsi.ts'
import { hashDegeri } from '../yonlendirme.ts'

const ANTRENMAN_METRIGI = 'antrenman_sayisi'
const ACIK_GOREV_SINIRI = 4
const YAKLASAN_SINIRI = 2
const YAKLASAN_GUN = 7
const DERS_YOK: readonly Ders[] = []

export function BugunSayfasi({
  ozet,
  metrikler,
  ayarlar,
  simdi,
}: {
  ozet: DurumOzeti
  metrikler: readonly GunlukMetrik[]
  ayarlar: Ayarlar
  simdi: Date
}) {
  const { bugun } = ozet
  const { saatDilimi } = ayarlar
  const { sorgu: gorevSorgu, gorevler } = useGorevler()
  const dersSorgu = useQuery({ queryKey: SORGU_ANAHTARLARI.dersler, queryFn: dersleriGetir })
  const dersler = dersSorgu.data ?? DERS_YOK
  const cihazSorgu = useQuery({ queryKey: SORGU_ANAHTARLARI.cihazlar, queryFn: cihazlariGetir })
  const nabiz = veriNabzi(cihazSorgu.data ?? [], metrikler, bugun, simdi.getTime())
  const odak = heatmapBagliMi(cihazSorgu.data ?? [])
  const islem = useGeriAlinir()
  const isaret = useIsaretMutasyonlari()
  const [taslak, setTaslak] = useState<GorevTaslagi | null>(null)

  const gruplar = useMemo(
    () => gorevleriGrupla(gorevler, bugun, simdi, ayarlar),
    [gorevler, bugun, simdi, ayarlar],
  )
  const isler = useMemo(
    () => gunIsi(ozet, gorevOzeti(gorevler, bugun, simdi, ayarlar)),
    [ozet, gorevler, bugun, simdi, ayarlar],
  )
  const ders = useMemo(
    () => derslerOzeti(dersler, simdi.getTime(), saatDilimi),
    [dersler, simdi, saatDilimi],
  )
  const isAdlari = useMemo(() => isAdlariniTopla(dersler, gorevler), [dersler, gorevler])

  const acikGorevler = gruplar.bugun.filter((g) => g.yapildiMs === null)
  const bitenGorevler = gruplar.bugun.filter((g) => g.yapildiMs !== null)
  const yaklasanlar = [
    ...ders.aktif.flatMap(({ ders: d, kalanGun }) => {
      if (d.tarihMs === null || kalanGun === null || kalanGun > YAKLASAN_GUN) return []
      const { tarih, saat } = sonTarihCoz(d.tarihMs, saatDilimi)
      return [
        {
          id: d.id,
          ms: d.tarihMs,
          baslik: `${d.ad} ${d.tur === 'sinav' ? 'sınavı' : 'teslimi'}`,
          bilgi: `${tarihMetni(tarih)} ${saat}`,
          kalan: kalanGunMetni(kalanGun),
        },
      ]
    }),
    // Günü bugün olan ya da geciken görev zaten listede; burada yalnız ileride teslimi olanlar var.
    ...[...gruplar.hafta, ...gruplar.sonra].flatMap((g) =>
      g.yapildiMs === null &&
      g.sonTarihMs !== null &&
      g.sonTarihMs <= simdi.getTime() + YAKLASAN_GUN * 86_400_000
        ? [
            {
              id: g.id,
              ms: g.sonTarihMs,
              baslik: g.baslik,
              bilgi: sonTarihMetni(g.sonTarihMs, bugun, saatDilimi),
              kalan: null,
            },
          ]
        : [],
    ),
  ].sort((a, b) => a.ms - b.ms)

  const antrenman = siradakiAntrenmanMetni(ozet.siradakiAntrenman, bugun)
  const kartlar = [...ozet.gunlukKartlar, ...ozet.haftalikKartlar]

  const gorevSatiri = (g: Gorev) => (
    <GorevSatiri
      key={g.id}
      gorev={g}
      satirGunu={bugun}
      bugun={bugun}
      saatDilimi={saatDilimi}
      odak={odak}
      isaretle={islem.gorevBitir}
      duzenle={(gorev) => setTaslak({ gorev })}
    />
  )

  const hedefSatiri = (kart: Kart) => (
    <HedefSatiri
      key={kart.hedefId}
      kart={kart}
      gun={bugun}
      tempo={tempoHesapla(kart, simdi, ayarlar, bugun)}
      antrenman={kart.metrik === ANTRENMAN_METRIGI ? antrenman : null}
      isaretle={(deger, onceki) => islem.hedefIsaretle(kart, bugun, deger, onceki)}
      isaretiKaldir={() => isaret.sil.mutate({ hedefId: kart.hedefId, tarih: bugun })}
    />
  )

  if (gorevSorgu.isPending) return <p className="text-sm text-gece-400">Görevler yükleniyor…</p>

  return (
    <section className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-10">
      <header className="flex items-center justify-between gap-4 lg:col-span-2">
        <div>
          <h1 className="text-4xl leading-none font-extrabold tracking-tight sm:text-6xl">
            {kalanMetni(isler)}
          </h1>
          <p className="mt-2 text-lg font-bold text-isik-500">
            {seriMetni(ozet.zincir.uzunluk)}
            {ozet.kalkanNotu && (
              <span className="font-semibold text-gok-300"> · dün kalkan kullanıldı</span>
            )}
          </p>
        </div>
        <Ay isler={isler} />
      </header>

      <div className="lg:col-start-2">
        <HaftaSehri gunler={haftaSehri(bugun, isler, ozet.zincir.gunDurumlari)} isler={isler} />
      </div>

      <div className="flex flex-col gap-4 rounded-2xl bg-gece-900 p-4 sm:p-6 lg:col-start-1 lg:row-span-2 lg:row-start-2">
        <HizliEkle
          bugun={bugun}
          ayarlar={ayarlar}
          dersler={isAdlari}
          ayrintiliAc={(baslik, plan) =>
            setTaslak({ baslik, isAdi: '', plan: plan ?? { gun: bugun, hafta: null } })
          }
        />
        <HataKutusu hata={islem.hata ?? isaret.hata} />
        <HataKutusu hata={gorevSorgu.error} tekrarDene={() => void gorevSorgu.refetch()} />
        <HataKutusu hata={dersSorgu.error} tekrarDene={() => void dersSorgu.refetch()} />

        {nabiz?.uyari && (
          <details className="rounded-xl bg-mercan-950 px-4 text-mercan-300">
            <summary className="flex min-h-12 items-center justify-between gap-3 font-bold select-none">
              {nabiz.metin}
              <span className="text-sm font-semibold text-mercan-200">Ne yapayım?</span>
            </summary>
            <p className="pb-3 text-sm text-mercan-100">
              Telefonda CheckPaper&apos;ı açıp sağ üstteki yenile düğmesine dokun. Düzelmezse sebebi
              o ekranın en altında yazar.{' '}
              <a href={hashDegeri('ayarlar', 'cihazlar')} className="font-semibold underline">
                Cihazlara bak
              </a>
            </p>
          </details>
        )}

        {gruplar.geciken.length > 0 && (
          <Gecikenler
            gorevler={gruplar.geciken}
            bugun={bugun}
            simdi={simdi}
            bitir={(g) => islem.gorevBitir(g, true)}
            sil={islem.gorevSil}
            duzenle={(gorev) => setTaslak({ gorev })}
            tasi={(liste, gun) =>
              islem.gorevleriTasi(liste, gun, gun === bugun ? 'bugüne' : 'yarına', ayarlar)
            }
          />
        )}

        <ul className="flex flex-col">
          {ders.simdiCalis && (
            <li>
              <IsSatiri
                onay={<Isaret ad="bugun" />}
                baslik={ders.simdiCalis.konu.ad}
                bilgi={`Sıradaki ders: ${ders.simdiCalis.ders.ad}`}
                eylem={
                  odak && (
                    <OdakDugmesi ad={ders.simdiCalis.ders.ad} dakika={ders.simdiCalis.kalanDk} />
                  )
                }
                sag={sureMetni(ders.simdiCalis.kalanDk)}
                href={hashDegeri('plan', 'dersler')}
              />
            </li>
          )}
          {yaklasanlar.slice(0, YAKLASAN_SINIRI).map((y) => (
            <li key={y.id}>
              <IsSatiri
                onay={<Isaret ad="plan" />}
                baslik={y.baslik}
                bilgi={y.bilgi}
                sag={y.kalan && <span className="text-isik-300">{y.kalan}</span>}
              />
            </li>
          ))}
          {acikGorevler.slice(0, ACIK_GOREV_SINIRI).map(gorevSatiri)}
        </ul>

        {acikGorevler.length > ACIK_GOREV_SINIRI && (
          <Katlanan baslik={`${acikGorevler.length - ACIK_GOREV_SINIRI} görev daha`}>
            {acikGorevler.slice(ACIK_GOREV_SINIRI).map(gorevSatiri)}
          </Katlanan>
        )}
        {bitenGorevler.length > 0 && (
          <Katlanan baslik={`Biten ${bitenGorevler.length} görev`}>
            {bitenGorevler.map(gorevSatiri)}
          </Katlanan>
        )}
        {gruplar.bugun.length + gruplar.geciken.length === 0 && (
          <p className="text-gece-400">Bugüne yazılmış görev yok.</p>
        )}
      </div>

      <div className="rounded-2xl bg-gece-900 p-4 sm:p-6 lg:col-start-2">
        <h2 className="mb-1 text-xl font-bold">Hedefler</h2>
        {kartlar.length > 0 ? (
          <ul className="flex flex-col gap-1.5">{kartlar.map(hedefSatiri)}</ul>
        ) : (
          <p className="text-gece-400">
            Henüz hedef yok.{' '}
            <a href={hashDegeri('hedefler')} className="font-semibold text-isik-300 underline">
              Hedef ekle
            </a>
          </p>
        )}
        {nabiz && !nabiz.uyari && <p className="mt-4 text-sm text-gece-400">{nabiz.metin}</p>}
      </div>

      {taslak && (
        <GorevPenceresi
          taslak={taslak}
          isAdlari={isAdlari}
          bugun={bugun}
          saatDilimi={saatDilimi}
          kapat={() => setTaslak(null)}
          sil={islem.gorevSil}
        />
      )}
    </section>
  )
}
