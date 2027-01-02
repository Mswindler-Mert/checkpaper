import {
  islereGoreGrupla,
  kalanDakika,
  type Ayarlar,
  type Ders,
  type Gorev,
  type GorevAyarlari,
  type GunAnahtari,
  type IsGrubu,
} from '@checkpaper/core'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState, type ReactNode } from 'react'

import { Gecikenler } from '../bilesenler/Gecikenler.tsx'
import { GorevPenceresi, type GorevTaslagi } from '../bilesenler/GorevPenceresi.tsx'
import { GorevSatiri, IsKisimSatiri } from '../bilesenler/GorevSatiri.tsx'
import { HataKutusu } from '../bilesenler/HataKutusu.tsx'
import { HizliEkle } from '../bilesenler/HizliEkle.tsx'
import { Isaret, IsSatiri, Katlanan } from '../bilesenler/IsSatiri.tsx'
import { kisaGunMetni, sureMetni } from '../bilesenler/gorevMetni.ts'
import { isAdlariniTopla } from '../bilesenler/isAdlari.ts'
import { planGunleri, PLAN_GUN_SAYISI } from '../bilesenler/planGunleri.ts'
import { dersleriGetir, SORGU_ANAHTARLARI } from '../db/sorgular.ts'
import { useGeriAlinir } from '../kancalar/useGeriAlinir.ts'
import { useGorevler } from '../kancalar/useGorevler.ts'
import { hashDegeri } from '../yonlendirme.ts'

const DERS_YOK: readonly Ders[] = []

/** Plan: gecikenler, bugünden başlayan yedi gün (sınavlarla birlikte), sonrası ve bitenler. */
export function GorevlerSayfasi({
  bugun,
  simdi,
  ayarlar,
}: {
  bugun: GunAnahtari
  simdi: Date
  ayarlar: Ayarlar
}) {
  const { saatDilimi } = ayarlar
  const { sorgu: gorevlerSorgu, gorevler } = useGorevler()
  const dersSorgu = useQuery({ queryKey: SORGU_ANAHTARLARI.dersler, queryFn: dersleriGetir })
  const dersler = dersSorgu.data ?? DERS_YOK
  const islem = useGeriAlinir()
  const [taslak, setTaslak] = useState<GorevTaslagi | null>(null)

  const plan = useMemo(
    () => planGunleri(gorevler, dersler, bugun, simdi, ayarlar),
    [gorevler, dersler, bugun, simdi, ayarlar],
  )
  const isGruplari = useMemo(
    () =>
      islereGoreGrupla(gorevler, ayarlar).sort(
        (a, b) => Number(a.biten === a.toplam) - Number(b.biten === b.toplam),
      ),
    [gorevler, ayarlar],
  )
  const isAdlari = useMemo(() => isAdlariniTopla(dersler, gorevler), [dersler, gorevler])

  const duzenle = (gorev: Gorev) => setTaslak({ gorev })

  if (gorevlerSorgu.isPending) {
    return <p className="text-sm text-gece-400">Görevler yükleniyor…</p>
  }

  if (gorevlerSorgu.error) {
    return <HataKutusu hata={gorevlerSorgu.error} tekrarDene={() => void gorevlerSorgu.refetch()} />
  }

  const satirlar = (liste: readonly Gorev[], satirGunu: GunAnahtari | null) =>
    liste.map((g) => (
      <GorevSatiri
        key={g.id}
        gorev={g}
        satirGunu={satirGunu}
        bugun={bugun}
        ayarlar={ayarlar}
        ayrinti
        isaretle={islem.gorevBitir}
        duzenle={duzenle}
      />
    ))

  const yakin = [...plan.gunler.flatMap((g) => g.gorevler), ...plan.hafta]
  const yakinDk = kalanDakika(yakin)

  return (
    <section className="flex flex-col gap-5">
      <p className="text-lg font-bold text-isik-500">
        {PLAN_GUN_SAYISI} günde {yakin.length} iş
        {yakinDk > 0 && `, yaklaşık ${sureMetni(yakinDk)}`}
      </p>

      <div className="rounded-2xl bg-gece-900 p-4">
        <HizliEkle
          bugun={bugun}
          ayarlar={ayarlar}
          dersler={isAdlari}
          ayrintiliAc={(baslik, p) =>
            setTaslak({ baslik, isAdi: '', plan: p ?? { gun: bugun, hafta: null } })
          }
        />
      </div>

      <HataKutusu hata={islem.hata} />
      <HataKutusu hata={dersSorgu.error} tekrarDene={() => void dersSorgu.refetch()} />

      {plan.geciken.length > 0 && (
        <Gecikenler
          gorevler={plan.geciken}
          bugun={bugun}
          simdi={simdi}
          bitir={(g) => islem.gorevBitir(g, true)}
          sil={islem.gorevSil}
          duzenle={duzenle}
          tasi={(liste, gun) =>
            islem.gorevleriTasi(liste, gun, gun === bugun ? 'bugüne' : 'yarına', ayarlar)
          }
        />
      )}

      {plan.gunler.map((g) => (
        <PlanKutusu key={g.gun} baslik={kisaGunMetni(g.gun, bugun)}>
          {g.dersler.map((d) => (
            <li key={d.id}>
              <a href={hashDegeri('plan', 'dersler')} className="block rounded-xl">
                <IsSatiri
                  onay={<Isaret ad="plan" />}
                  baslik={`${d.ad} ${d.tur === 'sinav' ? 'sınavı' : 'teslimi'}`}
                  sag={<span className="text-isik-300">{d.saat}</span>}
                />
              </a>
            </li>
          ))}
          {satirlar(g.gorevler, g.gun)}
          {g.gorevler.length + g.dersler.length === 0 && (
            <li className="py-2 text-gece-400">Açık görev yok.</li>
          )}
        </PlanKutusu>
      ))}
      {plan.hafta.length > 0 && (
        <PlanKutusu baslik="Bu hafta bir gün">{satirlar(plan.hafta, bugun)}</PlanKutusu>
      )}
      {plan.sonra.length > 0 && (
        <PlanKutusu baslik="Sonra">{satirlar(plan.sonra, null)}</PlanKutusu>
      )}

      {isGruplari.length > 0 && (
        <details className="group/isler rounded-2xl bg-gece-900 px-4 py-2 sm:px-6">
          <summary className="flex min-h-11 items-center text-xl font-bold select-none">
            <span
              aria-hidden="true"
              className="mr-2 text-base text-gece-400 transition-transform group-open/isler:rotate-90"
            >
              ▸
            </span>
            İşler ve kısımları
          </summary>
          <div className="flex flex-col gap-3 py-2">
            {isGruplari.map((grup) => (
              <IsGrubuKutusu
                key={grup.anahtar}
                grup={grup}
                bugun={bugun}
                simdi={simdi}
                ayarlar={ayarlar}
                isaretle={islem.gorevBitir}
                duzenle={duzenle}
                kisimEkle={(isAdi) =>
                  setTaslak({ baslik: '', isAdi, plan: { gun: bugun, hafta: null } })
                }
              />
            ))}
          </div>
        </details>
      )}

      {plan.biten.length > 0 && (
        <div className="rounded-2xl bg-gece-900 px-4 py-2 sm:px-6">
          <Katlanan baslik={`Biten ${plan.biten.length} görev`}>
            {satirlar(plan.biten, null)}
          </Katlanan>
        </div>
      )}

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

function PlanKutusu({ baslik, children }: { baslik: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-gece-900 p-4 sm:px-6">
      <h2 className="text-xl font-bold">{baslik}</h2>
      <ul className="flex flex-col">{children}</ul>
    </div>
  )
}

function IsGrubuKutusu({
  grup,
  bugun,
  simdi,
  ayarlar,
  isaretle,
  duzenle,
  kisimEkle,
}: {
  grup: IsGrubu
  bugun: GunAnahtari
  simdi: Date
  ayarlar: GorevAyarlari
  isaretle: (gorev: Gorev, yapildi: boolean) => void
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
            ayarlar={ayarlar}
            isaretiDegistir={(_id, yapildi) => isaretle(gorev, yapildi)}
            duzenle={duzenle}
          />
        ))}
      </ul>
    </div>
  )
}
