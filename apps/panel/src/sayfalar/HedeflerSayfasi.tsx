import {
  BASLANGIC_HEDEF_SABLONLARI,
  gecerliSurum,
  gunEkle,
  metrikBirimEtiketi,
  TUM_HAFTA_GUNLERI,
  type GunAnahtari,
  type Hedef,
  type HedefSurumu,
} from '@checkpaper/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { metrikAdi } from '../bilesenler/adlar.ts'
import { HataKutusu } from '../bilesenler/HataKutusu.tsx'
import { Modal } from '../bilesenler/Modal.tsx'
import {
  hedefGuncelle,
  hedefKaliciSil,
  hedefleriYenidenSirala,
  hedefOlustur,
  hedefSurumuKaydet,
} from '../db/mutasyonlar.ts'
import { SORGU_ANAHTARLARI } from '../db/sorgular.ts'
import { HedefFormu, type HedefFormDegerleri } from './HedefFormu.tsx'

export function HedeflerSayfasi({
  hedefler,
  surumler,
  bugun,
}: {
  hedefler: readonly Hedef[]
  surumler: readonly HedefSurumu[]
  bugun: GunAnahtari
}) {
  const queryClient = useQueryClient()
  const [yeniAcik, setYeniAcik] = useState(false)
  const [duzenlenen, setDuzenlenen] = useState<Hedef | null>(null)
  const [silinecek, setSilinecek] = useState<Hedef | null>(null)
  const [seciliSablonlar, setSeciliSablonlar] = useState<string[]>(() =>
    BASLANGIC_HEDEF_SABLONLARI.filter((s) => s.m1VarsayilanSecili).map((s) => s.anahtar),
  )

  async function hedefleriYenile() {
    await queryClient.invalidateQueries({ queryKey: SORGU_ANAHTARLARI.hedefler })
  }

  const olusturMutasyon = useMutation({
    mutationFn: async (degerler: HedefFormDegerleri) => {
      const enBuyukSira = hedefler.reduce((maks, h) => Math.max(maks, h.sira), 0)
      await hedefOlustur({
        baslik: degerler.baslik,
        metrik: degerler.metrik,
        periyot: degerler.periyot,
        yon: degerler.yon,
        tamEsik: degerler.tamEsik,
        bronzEsik: degerler.bronzEsik,
        aktifGunler: degerler.aktifGunler,
        gecerliBaslangic: bugun,
        sira: enBuyukSira + 10,
        arkaplandaGoster: degerler.arkaplandaGoster,
      })
    },
    onSuccess: async () => {
      setYeniAcik(false)
      await hedefleriYenile()
    },
  })

  const duzenleMutasyon = useMutation({
    mutationFn: async ({ hedef, degerler }: { hedef: Hedef; degerler: HedefFormDegerleri }) => {
      await hedefGuncelle(hedef.id, {
        baslik: degerler.baslik,
        arkaplandaGoster: degerler.arkaplandaGoster,
      })
      await hedefSurumuKaydet({
        hedefId: hedef.id,
        yon: hedef.yon,
        gecerliBaslangic: bugun,
        tamEsik: degerler.tamEsik,
        bronzEsik: degerler.bronzEsik,
        aktifGunler: degerler.aktifGunler,
      })
    },
    onSuccess: async () => {
      setDuzenlenen(null)
      await hedefleriYenile()
    },
  })

  const sablonEkleMutasyon = useMutation({
    mutationFn: async () => {
      const eklenecekler = BASLANGIC_HEDEF_SABLONLARI.filter((s) =>
        seciliSablonlar.includes(s.anahtar),
      )
      for (const sablon of eklenecekler) {
        await hedefOlustur({
          baslik: sablon.baslik,
          metrik: sablon.metrik,
          periyot: sablon.periyot,
          yon: sablon.yon,
          tamEsik: sablon.tamEsik,
          bronzEsik: sablon.bronzEsik,
          aktifGunler: TUM_HAFTA_GUNLERI,
          gecerliBaslangic: bugun,
          sira: sablon.sira,
          arkaplandaGoster: true,
        })
      }
    },
    onSuccess: hedefleriYenile,
  })

  const durdurMutasyon = useMutation({
    mutationFn: async (hedefId: string) => {
      // K4: bitis_tarihi = dün -> geçmiş halkalar korunur, bugünden itibaren değerlendirilmez
      await hedefGuncelle(hedefId, { bitisTarihi: gunEkle(bugun, -1) })
    },
    onSuccess: hedefleriYenile,
  })

  const arkaplanDegistirMutasyon = useMutation({
    mutationFn: async ({ id, goster }: { id: string; goster: boolean }) => {
      await hedefGuncelle(id, { arkaplandaGoster: goster })
    },
    onSuccess: hedefleriYenile,
  })

  const siralaMutasyon = useMutation({
    mutationFn: hedefleriYenidenSirala,
    onSuccess: hedefleriYenile,
  })

  const silMutasyon = useMutation({
    mutationFn: async (hedefId: string) => {
      await hedefKaliciSil(hedefId)
    },
    onSuccess: async () => {
      setSilinecek(null)
      await Promise.all([
        hedefleriYenile(),
        queryClient.invalidateQueries({ queryKey: SORGU_ANAHTARLARI.isaretler }),
      ])
    },
  })

  const aktifHedefler = hedefler.filter((h) => h.bitisTarihi === null || h.bitisTarihi >= bugun)
  const bitmisHedefler = hedefler.filter((h) => h.bitisTarihi !== null && h.bitisTarihi < bugun)

  function sablonSecimiDegistir(anahtar: string) {
    setSeciliSablonlar((onceki) =>
      onceki.includes(anahtar) ? onceki.filter((a) => a !== anahtar) : [...onceki, anahtar],
    )
  }

  function siraKaydir(indeks: number, yon: -1 | 1) {
    const hedefIndeks = indeks + yon
    if (hedefIndeks < 0 || hedefIndeks >= aktifHedefler.length) return
    const kopya = [...aktifHedefler]
    const birinci = kopya[indeks]
    const ikinci = kopya[hedefIndeks]
    if (!birinci || !ikinci) return
    kopya[indeks] = ikinci
    kopya[hedefIndeks] = birinci
    siralaMutasyon.mutate(kopya)
  }

  const mutasyonHatasi =
    olusturMutasyon.error ??
    duzenleMutasyon.error ??
    sablonEkleMutasyon.error ??
    durdurMutasyon.error ??
    arkaplanDegistirMutasyon.error ??
    siralaMutasyon.error ??
    silMutasyon.error

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-zinc-100">Hedefler</h2>
          <p className="text-sm text-zinc-400">
            Eşik değişiklikleri geçmişi bozmaz; durdurulan hedefler bugünden itibaren devre dışı
            kalır.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setYeniAcik(true)}
          className="rounded-lg bg-emerald-500 px-3.5 py-2 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400"
        >
          + Yeni hedef
        </button>
      </div>

      <HataKutusu hata={mutasyonHatasi} />

      {hedefler.length === 0 && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
          <h3 className="text-base font-medium text-zinc-100">Başlangıç hedef şablonları</h3>
          <p className="mt-1 text-xs text-zinc-400">
            Şimdi takip etmek istediklerini seçip tek tıkla ekleyebilirsin. Sosyal medya hedefleri
            mobil kaynak (M5 Android yardımcı) tamamlanana kadar varsayılan olarak işaretsizdir; PC
            Heatmap senkronu veya manuel giriş için şimdi de seçebilirsin.
          </p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {BASLANGIC_HEDEF_SABLONLARI.map((sablon) => {
              const secili = seciliSablonlar.includes(sablon.anahtar)
              return (
                <label
                  key={sablon.anahtar}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-sm transition ${
                    secili
                      ? 'border-emerald-500/40 bg-emerald-500/10'
                      : 'border-zinc-800 bg-zinc-950/60'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={secili}
                    onChange={() => sablonSecimiDegistir(sablon.anahtar)}
                    className="mt-0.5 size-4 accent-emerald-500"
                  />
                  <span className="flex flex-col">
                    <span className="font-medium text-zinc-100">{sablon.baslik}</span>
                    <span className="text-xs text-zinc-400">
                      {sablon.periyot === 'gunluk' ? 'Günlük' : 'Haftalık'} ·{' '}
                      {sablon.yon === 'en_az' ? 'en az' : 'en çok'} {sablon.tamEsik}{' '}
                      {metrikBirimEtiketi(sablon.metrik)}
                      {sablon.bronzEsik !== null ? ` (bronz ${sablon.bronzEsik})` : ''}
                    </span>
                  </span>
                </label>
              )
            })}
          </div>
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              disabled={seciliSablonlar.length === 0 || sablonEkleMutasyon.isPending}
              onClick={() => sablonEkleMutasyon.mutate()}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              {sablonEkleMutasyon.isPending
                ? 'Ekleniyor…'
                : `Seçilen ${seciliSablonlar.length} hedefi ekle`}
            </button>
          </div>
        </div>
      )}

      {aktifHedefler.length > 0 && (
        <ul className="flex flex-col gap-2.5">
          {aktifHedefler.map((hedef, indeks) => {
            const hedefSurumleri = surumler.filter((s) => s.hedefId === hedef.id)
            const surum = gecerliSurum(hedefSurumleri, bugun)
            const birim = metrikBirimEtiketi(hedef.metrik)
            return (
              <li
                key={hedef.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4"
              >
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-zinc-100">{hedef.baslik}</span>
                    <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300">
                      {hedef.periyot === 'gunluk' ? 'Günlük' : 'Haftalık'}
                    </span>
                    {!hedef.arkaplandaGoster && (
                      <span className="rounded-md bg-zinc-800/70 px-2 py-0.5 text-xs text-zinc-400">
                        Arkaplanda gizli
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-400">
                    {metrikAdi(hedef.metrik)} ·{' '}
                    {surum ? (
                      <>
                        {hedef.yon === 'en_az' ? '≥' : '≤'} {surum.tamEsik} {birim}
                        {surum.bronzEsik !== null ? ` (bronz ${surum.bronzEsik})` : ''}
                      </>
                    ) : (
                      <span className="text-amber-300">Eşik tanımlı değil</span>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={indeks === 0 || siralaMutasyon.isPending}
                    onClick={() => siraKaydir(indeks, -1)}
                    aria-label="Yukarı taşı"
                    className="rounded-lg border border-zinc-800 px-2 py-1 text-xs text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={indeks === aktifHedefler.length - 1 || siralaMutasyon.isPending}
                    onClick={() => siraKaydir(indeks, 1)}
                    aria-label="Aşağı taşı"
                    className="rounded-lg border border-zinc-800 px-2 py-1 text-xs text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      arkaplanDegistirMutasyon.mutate({
                        id: hedef.id,
                        goster: !hedef.arkaplandaGoster,
                      })
                    }
                    className="rounded-lg border border-zinc-800 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
                  >
                    {hedef.arkaplandaGoster ? 'Arkaplanda gizle' : 'Arkaplanda göster'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDuzenlenen(hedef)}
                    className="rounded-lg border border-zinc-700 px-2.5 py-1 text-xs text-zinc-200 hover:bg-zinc-800"
                  >
                    Düzenle
                  </button>
                  <button
                    type="button"
                    disabled={durdurMutasyon.isPending}
                    onClick={() => durdurMutasyon.mutate(hedef.id)}
                    className="rounded-lg border border-amber-500/30 px-2.5 py-1 text-xs text-amber-200 hover:bg-amber-500/10"
                  >
                    Sonlandır
                  </button>
                  <button
                    type="button"
                    onClick={() => setSilinecek(hedef)}
                    className="rounded-lg border border-red-500/30 px-2.5 py-1 text-xs text-red-300 hover:bg-red-500/10"
                  >
                    Sil
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {bitmisHedefler.length > 0 && (
        <div className="mt-2 flex flex-col gap-2">
          <h3 className="text-sm font-medium text-zinc-400">
            Sonlandırılmış hedefler (geçmişi korunuyor)
          </h3>
          <ul className="flex flex-col gap-2">
            {bitmisHedefler.map((hedef) => (
              <li
                key={hedef.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/60 bg-zinc-900/30 px-4 py-3 text-sm text-zinc-400"
              >
                <span>
                  {hedef.baslik}{' '}
                  <span className="font-mono text-xs text-zinc-500">
                    (son gün: {hedef.bitisTarihi})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setSilinecek(hedef)}
                  className="rounded-lg border border-red-500/30 px-2.5 py-1 text-xs text-red-300 hover:bg-red-500/10"
                >
                  Geçmişiyle sil
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Modal acik={yeniAcik} baslik="Yeni hedef ekle" kapat={() => setYeniAcik(false)}>
        <HedefFormu
          surumler={[]}
          bugun={bugun}
          yukleniyor={olusturMutasyon.isPending}
          kaydet={(degerler) => olusturMutasyon.mutate(degerler)}
          iptal={() => setYeniAcik(false)}
        />
      </Modal>

      <Modal acik={duzenlenen !== null} baslik="Hedefi düzenle" kapat={() => setDuzenlenen(null)}>
        {duzenlenen && (
          <HedefFormu
            mevcutHedef={duzenlenen}
            surumler={surumler.filter((s) => s.hedefId === duzenlenen.id)}
            bugun={bugun}
            yukleniyor={duzenleMutasyon.isPending}
            kaydet={(degerler) => duzenleMutasyon.mutate({ hedef: duzenlenen, degerler })}
            iptal={() => setDuzenlenen(null)}
          />
        )}
      </Modal>

      <Modal
        acik={silinecek !== null}
        baslik="Hedefi geçmişten tamamen sil"
        kapat={() => setSilinecek(null)}
      >
        {silinecek && (
          <div className="flex flex-col gap-4 text-sm text-zinc-300">
            <p>
              <strong>{silinecek.baslik}</strong> hedefini silerseniz bu hedefe ait tüm eşik geçmişi
              ve manuel işaretler kalıcı olarak silinir; geçmiş gün halkaları ve zinciriniz yeniden
              hesaplanır.
            </p>
            <p className="text-xs text-zinc-400">
              Geçmişi korumak istiyorsanız &quot;Sil&quot; yerine &quot;Sonlandır&quot; seçeneğini
              kullanın.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSilinecek(null)}
                className="rounded-lg border border-zinc-700 px-3.5 py-2 text-sm text-zinc-300"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={silMutasyon.isPending}
                onClick={() => silMutasyon.mutate(silinecek.id)}
                className="rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-red-400 disabled:opacity-50"
              >
                {silMutasyon.isPending ? 'Siliniyor…' : 'Kalıcı olarak sil'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  )
}
