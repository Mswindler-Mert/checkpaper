import {
  DERS_KAPASITE_EN_AZ_DK,
  DERS_KAPASITE_EN_COK_DK,
  derslerOzeti,
  dersRaporuIstegi,
  konulariSirala,
  saatSayisi,
  VARSAYILAN_DERS_KAPASITE_DK,
  type Ders,
  type DerslerOzeti,
  type DersKonusu,
  type DersOzeti,
  type KonuDurumu,
} from '@checkpaper/core'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'

import { HataKutusu } from '../bilesenler/HataKutusu.tsx'
import { Modal } from '../bilesenler/Modal.tsx'
import {
  DERS_TEMPOSU_ETIKETLERI,
  dersTarihMetni,
  kalanGunMetni,
  KONU_DURUMU_ETIKETLERI,
} from '../bilesenler/dersMetni.ts'
import { sureMetni } from '../bilesenler/gorevMetni.ts'
import { dersKapasitesiniGetir, dersleriGetir, SORGU_ANAHTARLARI } from '../db/sorgular.ts'
import { useDersMutasyonlari } from '../kancalar/useDersMutasyonlari.ts'
import { DersFormu, KonuFormu } from './DersFormlari.tsx'
import { RaporKutusu } from './RaporKutusu.tsx'

type Pencere =
  | { tur: 'rapor' }
  | { tur: 'ders'; ders: Ders | null }
  | { tur: 'dersSil'; ders: Ders }
  | { tur: 'konu'; ders: Ders; konu: DersKonusu | null }

const IKINCIL_DUGME =
  'rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 transition hover:bg-zinc-800'

const DURUMLAR: readonly KonuDurumu[] = ['baslamadi', 'anlatildi', 'bitti']

const TEMPO_RENGI = {
  yetisiyor: 'bg-emerald-500/15 text-emerald-300',
  sikisik: 'bg-amber-500/15 text-amber-300',
  yetismiyor: 'bg-red-500/15 text-red-300',
} as const

export function DerslerSayfasi({ simdi, saatDilimi }: { simdi: Date; saatDilimi: string }) {
  const derslerSorgu = useQuery({ queryKey: SORGU_ANAHTARLARI.dersler, queryFn: dersleriGetir })
  const kapasiteSorgu = useQuery({
    queryKey: SORGU_ANAHTARLARI.dersKapasitesi,
    queryFn: dersKapasitesiniGetir,
  })
  const m = useDersMutasyonlari()
  const [pencere, setPencere] = useState<Pencere | null>(null)

  const kapasiteDk = kapasiteSorgu.data ?? VARSAYILAN_DERS_KAPASITE_DK
  const dersler = useMemo(() => derslerSorgu.data ?? [], [derslerSorgu.data])
  const ozet = useMemo(
    () => derslerOzeti(dersler, simdi.getTime(), saatDilimi, kapasiteDk),
    [dersler, simdi, saatDilimi, kapasiteDk],
  )

  function ac(yeni: Pencere) {
    for (const mutasyon of [m.kaydet, m.sil, m.konuKaydet, m.konuyuSil, m.rapor]) mutasyon.reset()
    setPencere(yeni)
  }
  const kapat = () => setPencere(null)
  const bitince = { onSuccess: kapat }

  if (derslerSorgu.isPending) return <p className="text-sm text-zinc-400">Dersler yükleniyor…</p>
  if (derslerSorgu.error) {
    return <HataKutusu hata={derslerSorgu.error} tekrarDene={() => void derslerSorgu.refetch()} />
  }

  const kart = (o: DersOzeti) => (
    <DersKarti
      key={o.ders.id}
      ozet={o}
      saatDilimi={saatDilimi}
      duzenle={() => ac({ tur: 'ders', ders: o.ders })}
      konuAc={(konu) => ac({ tur: 'konu', ders: o.ders, konu })}
      durumDegistir={(id, durum) => m.konuDurumu.mutate({ id, durum })}
    />
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-zinc-100">Dersler</h2>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => ac({ tur: 'ders', ders: null })}
            className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-300 transition hover:bg-zinc-800"
          >
            Ders ekle
          </button>
          <button
            type="button"
            onClick={() => ac({ tur: 'rapor' })}
            className="rounded-lg bg-emerald-500 px-3 py-2 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400"
          >
            Rapor yapıştır
          </button>
        </div>
      </div>

      <HataKutusu hata={m.konuDurumu.error ?? m.kapasite.error ?? kapasiteSorgu.error} />

      {dersler.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-zinc-700 p-6 text-sm text-zinc-400">
          Henüz ders yok. Önce dersi sınav tarihiyle ekle; sonra dersin altındaki "Rapor isteğini
          kopyala" düğmesiyle sohbetinden konu listesini alıp buraya yapıştır.
        </p>
      ) : (
        ozet.aktif.length > 0 && (
          <OzetKutusu key={kapasiteDk} ozet={ozet} kapasiteKaydet={(dk) => m.kapasite.mutate(dk)} />
        )
      )}

      {ozet.aktif.map(kart)}

      {ozet.gecmis.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm text-zinc-400">
            Tarihi geçenler ({ozet.gecmis.length})
          </summary>
          <div className="mt-3 flex flex-col gap-4 opacity-70">{ozet.gecmis.map(kart)}</div>
        </details>
      )}

      <Modal acik={pencere?.tur === 'rapor'} baslik="Rapor yapıştır" kapat={kapat}>
        <RaporKutusu
          dersler={dersler}
          saatDilimi={saatDilimi}
          yukleniyor={m.rapor.isPending}
          hata={m.rapor.error}
          uygula={(farklar) => m.rapor.mutate(farklar, bitince)}
        />
      </Modal>

      {pencere?.tur === 'ders' && (
        <Modal acik baslik={pencere.ders ? 'Dersi düzenle' : 'Ders ekle'} kapat={kapat}>
          <DersFormu
            mevcut={pencere.ders}
            dersler={dersler}
            saatDilimi={saatDilimi}
            yukleniyor={m.kaydet.isPending}
            hata={m.kaydet.error}
            kaydet={(ders) => m.kaydet.mutate({ id: pencere.ders?.id ?? null, ders }, bitince)}
            iptal={kapat}
            {...(pencere.ders
              ? { silIstegi: () => pencere.ders && ac({ tur: 'dersSil', ders: pencere.ders }) }
              : {})}
          />
        </Modal>
      )}

      {pencere?.tur === 'dersSil' && (
        <Modal acik baslik="Dersi sil" kapat={kapat}>
          <p className="text-sm text-zinc-300">
            {pencere.ders.ad} ve {pencere.ders.konular.length} konusu kalıcı olarak silinecek.
          </p>
          <HataKutusu hata={m.sil.error} />
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={kapat} className={IKINCIL_DUGME}>
              Vazgeç
            </button>
            <button
              type="button"
              disabled={m.sil.isPending}
              onClick={() => m.sil.mutate(pencere.ders.id, bitince)}
              className="rounded-lg bg-red-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-400 disabled:opacity-50"
            >
              Sil
            </button>
          </div>
        </Modal>
      )}

      {pencere?.tur === 'konu' && (
        <Modal
          acik
          baslik={`${pencere.ders.ad}: ${pencere.konu ? 'konuyu düzenle' : 'konu ekle'}`}
          kapat={kapat}
        >
          <KonuFormu
            ders={pencere.ders}
            mevcut={pencere.konu}
            yukleniyor={m.konuKaydet.isPending || m.konuyuSil.isPending}
            hata={m.konuKaydet.error ?? m.konuyuSil.error}
            kaydet={(konu) => m.konuKaydet.mutate({ dersId: pencere.ders.id, konu }, bitince)}
            iptal={kapat}
            {...(pencere.konu
              ? { silIstegi: () => pencere.konu && m.konuyuSil.mutate(pencere.konu.id, bitince) }
              : {})}
          />
        </Modal>
      )}
    </div>
  )
}

function OzetKutusu({
  ozet,
  kapasiteKaydet,
}: {
  ozet: DerslerOzeti
  kapasiteKaydet: (dakika: number) => void
}) {
  const [saat, setSaat] = useState(saatSayisi(ozet.kapasiteDk))
  const dakika = Math.round(Number(saat.replace(',', '.')) * 60)
  const gecerli = dakika >= DERS_KAPASITE_EN_AZ_DK && dakika <= DERS_KAPASITE_EN_COK_DK

  return (
    <section className="grid gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 sm:grid-cols-2">
      <div>
        <p className="text-sm text-zinc-400">Kalan çalışma</p>
        <p className="text-3xl font-semibold text-zinc-100">
          {saatSayisi(ozet.toplamKalanDk)} saat
        </p>
        {ozet.belirsizSayisi > 0 && (
          <p className="mt-1 text-xs text-amber-300">
            {ozet.belirsizSayisi} dersin konu listesi yok, toplama girmiyor.
          </p>
        )}
        {ozet.simdiCalis && (
          <p className="mt-3 text-sm text-zinc-300">
            Şimdi çalış: <span className="text-zinc-100">{ozet.simdiCalis.konu.ad}</span> (
            {ozet.simdiCalis.ders.ad}, {sureMetni(ozet.simdiCalis.kalanDk)})
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="text-zinc-300">
            Günde gereken:{' '}
            <b className="font-semibold text-zinc-100">{saatSayisi(ozet.gundeGerekenDk)} sa</b>
          </span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TEMPO_RENGI[ozet.tempo]}`}
          >
            {DERS_TEMPOSU_ETIKETLERI[ozet.tempo]}
          </span>
        </div>
        <form
          className="flex items-center gap-2 text-zinc-300"
          onSubmit={(o) => {
            o.preventDefault()
            if (gecerli) kapasiteKaydet(dakika)
          }}
        >
          <label htmlFor="ders-kapasite">Günde çalışabildiğim:</label>
          <input
            id="ders-kapasite"
            inputMode="decimal"
            value={saat}
            onChange={(o) => setSaat(o.target.value)}
            className="w-16 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-right text-zinc-100 outline-none focus:border-emerald-500"
          />
          sa
          {dakika !== ozet.kapasiteDk && (
            <button
              type="submit"
              disabled={!gecerli}
              className={`${IKINCIL_DUGME} disabled:opacity-50`}
            >
              Kaydet
            </button>
          )}
        </form>
        {!gecerli && <p className="text-xs text-red-300">0,5 ile 16 saat arasında olmalı.</p>}
        {ozet.ilkGun && (
          <p className="text-zinc-400">
            İlk sınav günü ({ozet.ilkGun.dersSayisi} ders): {saatSayisi(ozet.ilkGun.kalanDk)} saat
            kaldı
          </p>
        )}
      </div>
    </section>
  )
}

function DersKarti({
  ozet,
  saatDilimi,
  duzenle,
  konuAc,
  durumDegistir,
}: {
  ozet: DersOzeti
  saatDilimi: string
  duzenle: () => void
  konuAc: (konu: DersKonusu | null) => void
  durumDegistir: (konuId: string, durum: KonuDurumu) => void
}) {
  const { ders } = ozet
  const [kopya, setKopya] = useState<'tamam' | 'hata' | null>(null)
  const kalanGun = kalanGunMetni(ozet.kalanGun)

  async function istegiKopyala() {
    try {
      await navigator.clipboard.writeText(dersRaporuIstegi(ders, saatDilimi))
      setKopya('tamam')
    } catch {
      setKopya('hata')
    }
  }

  return (
    <section
      aria-label={ders.ad}
      className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold wrap-break-word text-zinc-100">{ders.ad}</h3>
          <p className="text-xs text-zinc-400">
            {dersTarihMetni(ders, saatDilimi)}
            {kalanGun && ` · ${kalanGun}`}
          </p>
        </div>
        <p className="shrink-0 text-right text-xl font-semibold text-zinc-100">
          {ozet.kalanDk === null ? (
            <span className="text-sm font-medium text-amber-300">Konu listesi yok</span>
          ) : (
            `${ozet.tahminiEksik ? '~' : ''}${saatSayisi(ozet.kalanDk)} sa`
          )}
        </p>
      </div>

      {ozet.konuSayisi > 0 && ozet.ortalamaDk !== null && (
        <>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-emerald-500"
              style={{ width: `${ozet.oran * 100}%` }}
            />
          </div>
          <p className="mt-1.5 text-xs text-zinc-400">
            {ozet.bitenKonu}/{ozet.konuSayisi} konu bitti · konu başına ortalama{' '}
            {sureMetni(ozet.ortalamaDk)}
          </p>
        </>
      )}
      {!ders.kapsamBelli && (
        <p className="mt-2 text-xs text-amber-300">Sınav kapsamı belli değil, hocaya sor.</p>
      )}

      {ozet.konuSayisi > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm text-zinc-300">Konular</summary>
          <ul className="mt-2 flex flex-col divide-y divide-zinc-800/80">
            {konulariSirala(ders.konular).map((k) => (
              <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <button
                  type="button"
                  onClick={() => konuAc(k)}
                  title="Konuyu düzenle"
                  className="min-w-0 flex-1 basis-52 text-left text-sm wrap-break-word text-zinc-200 hover:text-white"
                >
                  {k.ad}
                  <span className="ml-2 text-xs text-zinc-500">
                    {k.tahminiDk === null ? 'süre yok' : sureMetni(k.tahminiDk)}
                    {k.zayif && ' · zorlanıyorum'}
                  </span>
                </button>
                <div
                  role="group"
                  aria-label={`${k.ad} durumu`}
                  className="flex overflow-hidden rounded-lg border border-zinc-700"
                >
                  {DURUMLAR.map((d) => (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={k.durum === d}
                      onClick={() => k.durum !== d && durumDegistir(k.id, d)}
                      className={`px-2.5 py-1 text-xs transition ${
                        k.durum === d
                          ? 'bg-emerald-500/20 font-medium text-emerald-200'
                          : 'text-zinc-400 hover:bg-zinc-800'
                      }`}
                    >
                      {KONU_DURUMU_ETIKETLERI[d]}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void istegiKopyala()} className={IKINCIL_DUGME}>
          Rapor isteğini kopyala
        </button>
        <button type="button" onClick={() => konuAc(null)} className={IKINCIL_DUGME}>
          Konu ekle
        </button>
        <button type="button" onClick={duzenle} className={IKINCIL_DUGME}>
          Düzenle
        </button>
        {kopya && (
          <span
            role="status"
            className={`text-xs ${kopya === 'tamam' ? 'text-emerald-300' : 'text-red-300'}`}
          >
            {kopya === 'tamam' ? 'Kopyalandı, dersin sohbetine yapıştır.' : 'Kopyalanamadı.'}
          </span>
        )}
      </div>
    </section>
  )
}
