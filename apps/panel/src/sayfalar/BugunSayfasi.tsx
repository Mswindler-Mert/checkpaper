import {
  derslerOzeti,
  gecikmeNedeni,
  gorevleriGrupla,
  gorevOzeti,
  gunEkle,
  isAnahtari,
  siradakiAntrenmanMetni,
  sonTarihCoz,
  tempoHesapla,
  type Ayarlar,
  type Ders,
  type DurumOzeti,
  type Gorev,
  type GunAnahtari,
  type Kart,
} from '@checkpaper/core'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, type ReactNode } from 'react'

import { GorevPenceresi, type GorevTaslagi } from '../bilesenler/GorevPenceresi.tsx'
import { HataKutusu } from '../bilesenler/HataKutusu.tsx'
import { HedefSatiri } from '../bilesenler/HedefSatiri.tsx'
import { HizliEkle } from '../bilesenler/HizliEkle.tsx'
import { IsSatiri, Pencere } from '../bilesenler/IsSatiri.tsx'
import { Simge } from '../bilesenler/Simge.tsx'
import { kalanGunMetni } from '../bilesenler/dersMetni.ts'
import {
  gecikmeMetni,
  kompaktSonTarihMetni,
  sonTarihMetni,
  sureMetni,
  tarihMetni,
} from '../bilesenler/gorevMetni.ts'
import { dersleriGetir, SORGU_ANAHTARLARI } from '../db/sorgular.ts'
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

const ikincilDugme =
  'min-h-11 rounded-xl bg-gece-800 px-3.5 text-sm font-semibold text-gece-100 hover:bg-gece-700'

export function BugunSayfasi({
  ozet,
  ayarlar,
  simdi,
}: {
  ozet: DurumOzeti
  ayarlar: Ayarlar
  simdi: Date
}) {
  const { bugun } = ozet
  const { saatDilimi } = ayarlar
  const { sorgu: gorevSorgu, gorevler } = useGorevler()
  const dersSorgu = useQuery({ queryKey: SORGU_ANAHTARLARI.dersler, queryFn: dersleriGetir })
  const dersler = dersSorgu.data ?? DERS_YOK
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
    <li key={g.id}>
      <IsSatiri
        pencere={
          <Pencere
            yanik={g.yapildiMs !== null}
            etiket={g.baslik}
            onClick={() => islem.gorevBitir(g, g.yapildiMs === null)}
          />
        }
        baslik={g.baslik}
        bitti={g.yapildiMs !== null}
        bilgi={[
          g.isAdi.trim(),
          g.sonTarihMs === null ? '' : kompaktSonTarihMetni(g.sonTarihMs, bugun, bugun, saatDilimi),
        ]
          .filter((b) => b !== '')
          .join(' · ')}
        sag={g.tahminiDk === null ? null : sureMetni(g.tahminiDk)}
        onClick={() => setTaslak({ gorev: g })}
      />
    </li>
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
              <a href={hashDegeri('plan', 'dersler')} className="block rounded-xl">
                <IsSatiri
                  pencere={<Isaret ad="bugun" />}
                  baslik={ders.simdiCalis.konu.ad}
                  bilgi={`Sıradaki ders: ${ders.simdiCalis.ders.ad}`}
                  sag={sureMetni(ders.simdiCalis.kalanDk)}
                />
              </a>
            </li>
          )}
          {yaklasanlar.slice(0, YAKLASAN_SINIRI).map((y) => (
            <li key={y.id}>
              <IsSatiri
                pencere={<Isaret ad="plan" />}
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

/** Dersler önce, sonra görevlerde geçen diğer iş adları; büyük-küçük harf farkı tek sayılır. */
function isAdlariniTopla(dersler: readonly Ders[], gorevler: readonly Gorev[]): string[] {
  const adlar = new Map<string, string>()
  for (const ad of [...dersler.map((d) => d.ad), ...gorevler.map((g) => g.isAdi)]) {
    const anahtar = isAnahtari(ad)
    if (anahtar !== '' && !adlar.has(anahtar)) adlar.set(anahtar, ad.trim())
  }
  return [...adlar.values()]
}

function Isaret({ ad }: { ad: 'bugun' | 'plan' }) {
  return (
    <span className="flex size-11 shrink-0 items-center justify-center text-isik-300">
      <Simge ad={ad} />
    </span>
  )
}

function Katlanan({ baslik, children }: { baslik: string; children: ReactNode }) {
  return (
    <details>
      <summary className="flex min-h-11 items-center rounded-lg px-2 font-semibold text-gece-400 select-none">
        {baslik}
      </summary>
      <ul className="flex flex-col">{children}</ul>
    </details>
  )
}

/** Gecikenler tek satırda durur; hepsi tek dokunuşla yarına alınır ya da açılıp tek tek toparlanır. */
function Gecikenler({
  gorevler,
  bugun,
  simdi,
  bitir,
  sil,
  duzenle,
  tasi,
}: {
  gorevler: readonly Gorev[]
  bugun: GunAnahtari
  simdi: Date
  bitir: (gorev: Gorev) => void
  sil: (gorev: Gorev) => void
  duzenle: (gorev: Gorev) => void
  tasi: (gorevler: readonly Gorev[], gun: GunAnahtari) => void
}) {
  const [acik, setAcik] = useState(false)
  const yarin = gunEkle(bugun, 1)
  return (
    <div className="rounded-xl bg-mercan-950 p-2 pl-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={acik}
          onClick={() => setAcik((a) => !a)}
          className="min-h-11 flex-1 rounded-lg text-left text-lg font-bold text-mercan-300"
        >
          {gorevler.length} iş gecikti
          <span className="ml-2 text-sm font-semibold text-mercan-200">
            {acik ? 'Kapat' : 'Göster'}
          </span>
        </button>
        <button type="button" onClick={() => tasi(gorevler, yarin)} className={ikincilDugme}>
          {gorevler.length === 1 ? 'Yarına al' : 'Hepsini yarına al'}
        </button>
      </div>
      {acik && (
        <ul className="flex flex-col pr-2">
          {gorevler.map((g) => {
            const neden = gecikmeNedeni(g, bugun, simdi)
            return (
              <li key={g.id} className="flex flex-col pb-2 sm:flex-row sm:items-center sm:gap-3">
                <div className="min-w-0 flex-1">
                  <IsSatiri
                    pencere={<Pencere yanik={false} etiket={g.baslik} onClick={() => bitir(g)} />}
                    baslik={g.baslik}
                    bilgi={[g.isAdi.trim(), neden ? gecikmeMetni(neden).toLowerCase() : '']
                      .filter((b) => b !== '')
                      .join(' · ')}
                    onClick={() => duzenle(g)}
                  />
                </div>
                <div className="flex gap-2 pl-13 sm:pl-0">
                  <button type="button" onClick={() => tasi([g], bugun)} className={ikincilDugme}>
                    Bugüne al
                  </button>
                  {gorevler.length > 1 && (
                    <button type="button" onClick={() => tasi([g], yarin)} className={ikincilDugme}>
                      Yarına al
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => sil(g)}
                    className="min-h-11 rounded-xl px-3 text-sm font-semibold text-mercan-300 hover:underline"
                  >
                    Sil
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
