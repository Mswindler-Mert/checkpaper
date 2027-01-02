import {
  gecerliSurum,
  gunAraligi,
  gunDegerCozumu,
  gunEkle,
  gunlukKartlariHesapla,
  hedefAktifMi,
  isoHaftaGunu,
  metrikBirimEtiketi,
  type DurumOzeti,
  type Girdi,
  type GunAnahtari,
  type Halka,
} from '@checkpaper/core'
import { useState } from 'react'

import { HataKutusu } from '../bilesenler/HataKutusu.tsx'
import { HedefKarti } from '../bilesenler/HedefKarti.tsx'
import { ManuelGiris } from '../bilesenler/ManuelGiris.tsx'
import { Modal } from '../bilesenler/Modal.tsx'
import { YillikIzgara } from '../bilesenler/YillikIzgara.tsx'
import { ZincirOzeti } from '../bilesenler/ZincirOzeti.tsx'
import { useIsaretMutasyonlari } from '../kancalar/useIsaretMutasyonlari.ts'

const GUN_ADLARI = ['', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'] as const
const GECMIS_GUN_SAYISI = 60

const HALKA_STILI: Record<Halka, { etiket: string; sinif: string }> = {
  tam: { etiket: 'Tam', sinif: 'bg-isik-500/20 text-isik-300' },
  bronz: { etiket: 'Bronz', sinif: 'bg-bronz-500/20 text-bronz-300' },
  kalkan: { etiket: '🛡 Kalkan', sinif: 'bg-gok-500/20 text-gok-300' },
  yok: { etiket: 'Boş', sinif: 'bg-mercan-500/20 text-mercan-300' },
  notr: { etiket: 'Nötr', sinif: 'bg-gece-800 text-gece-500' },
}

export function GecmisSayfasi({
  girdi,
  ozet,
  bugun,
}: {
  girdi: Girdi
  ozet: DurumOzeti
  bugun: GunAnahtari
}) {
  const [secilenGun, setSecilenGun] = useState<GunAnahtari | null>(null)
  const { hata } = useIsaretMutasyonlari()

  const gunler = [...gunAraligi(gunEkle(bugun, -(GECMIS_GUN_SAYISI - 1)), bugun)].reverse()

  return (
    <section className="flex flex-col gap-5">
      <ZincirOzeti ozet={ozet} />
      <YillikIzgara ozet={ozet} gunSec={setSecilenGun} />
      <HataKutusu hata={hata} />

      <div className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-gece-400">Son {GECMIS_GUN_SAYISI} gün</h2>
        <ul className="flex flex-col gap-1.5">
          {gunler.map((gun) => {
            const halka = ozet.zincir.gunDurumlari.get(gun) ?? 'notr'
            const bugunMu = gun === bugun
            const stil =
              bugunMu && halka === 'yok'
                ? { etiket: 'Sürüyor', sinif: 'bg-gece-800 text-gece-300' }
                : HALKA_STILI[halka]
            return (
              <li
                key={gun}
                className="flex items-center justify-between gap-3 rounded-lg border border-gece-800/80 bg-gece-900 px-3 py-2"
              >
                <span className="font-mono text-sm text-gece-300">
                  {gun} <span className="text-gece-500">{GUN_ADLARI[isoHaftaGunu(gun)]}</span>
                  {bugunMu ? <span className="ml-1.5 text-xs text-isik-400">bugün</span> : null}
                </span>
                <span className="flex items-center gap-2">
                  <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${stil.sinif}`}>
                    {stil.etiket}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSecilenGun(gun)}
                    className="rounded-lg border border-gece-700 px-2.5 py-1 text-xs text-gece-200 hover:bg-gece-800"
                  >
                    Düzenle
                  </button>
                </span>
              </li>
            )
          })}
        </ul>
      </div>

      <Modal
        acik={secilenGun !== null}
        baslik={secilenGun ? `${secilenGun} günü` : 'Gün'}
        kapat={() => setSecilenGun(null)}
      >
        {secilenGun && <GunDetayi gun={secilenGun} bugun={bugun} girdi={girdi} />}
      </Modal>
    </section>
  )
}

function GunDetayi({ gun, bugun, girdi }: { gun: GunAnahtari; bugun: GunAnahtari; girdi: Girdi }) {
  const gunKapandi = gun < bugun
  const gunlukKartlar = gunlukKartlariHesapla(gun, bugun, girdi)

  const haftalikSatirlar = girdi.hedefler
    .filter((h) => h.periyot === 'haftalik')
    .filter((h) =>
      hedefAktifMi(
        h,
        gecerliSurum(
          girdi.surumler.filter((s) => s.hedefId === h.id),
          gun,
        ),
        gun,
      ),
    )
    .map((h) => ({ hedef: h, cozum: gunDegerCozumu(h, gun, girdi) }))

  return (
    <div className="flex flex-col gap-4">
      {gunKapandi && (
        <p className="rounded-lg border border-bronz-500/30 bg-bronz-500/10 px-3 py-2 text-xs text-bronz-200">
          Geçmiş bir günü düzenliyorsun. Kaydettiğin değer o günün halkasını ve zincirini yeniden
          hesaplatır.
        </p>
      )}

      {gunlukKartlar.length === 0 && haftalikSatirlar.length === 0 && (
        <p className="text-sm text-gece-400">Bu gün için aktif hedef yok.</p>
      )}

      {gunlukKartlar.length > 0 && (
        <ul className="flex flex-col gap-2.5">
          {gunlukKartlar.map((kart) => (
            <HedefKarti key={kart.hedefId} kart={kart} gun={gun} gunKapandi={gunKapandi} />
          ))}
        </ul>
      )}

      {haftalikSatirlar.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-medium text-gece-400">Haftalık hedeflere katkı</h3>
          <ul className="flex flex-col gap-2">
            {haftalikSatirlar.map(({ hedef, cozum }) => (
              <li
                key={hedef.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gece-800 bg-gece-900 p-3"
              >
                <span className="text-sm text-gece-100">{hedef.baslik}</span>
                <ManuelGiris
                  key={`${hedef.id}-${gun}-${cozum.deger ?? 'x'}-${cozum.manuel}`}
                  hedefId={hedef.id}
                  metrik={hedef.metrik}
                  periyot={hedef.periyot}
                  gun={gun}
                  deger={cozum.deger}
                  manuelMi={cozum.manuel}
                  birim={metrikBirimEtiketi(hedef.metrik)}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
