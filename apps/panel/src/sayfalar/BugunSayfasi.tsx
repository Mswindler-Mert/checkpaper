import {
  siradakiAntrenmanMetni,
  tempoHesapla,
  type Ayarlar,
  type DurumOzeti,
  type Kart,
} from '@checkpaper/core'

import { HataKutusu } from '../bilesenler/HataKutusu.tsx'
import { HedefKarti } from '../bilesenler/HedefKarti.tsx'
import { ZincirOzeti } from '../bilesenler/ZincirOzeti.tsx'
import { useIsaretMutasyonlari } from '../kancalar/useIsaretMutasyonlari.ts'

const ANTRENMAN_METRIGI = 'antrenman_sayisi'

export function BugunSayfasi({
  ozet,
  ayarlar,
  simdi,
}: {
  ozet: DurumOzeti
  ayarlar: Ayarlar
  simdi: Date
}) {
  const { hata } = useIsaretMutasyonlari()
  const antrenman = siradakiAntrenmanMetni(ozet.siradakiAntrenman, ozet.bugun)
  const kartProps = (kart: Kart) => ({
    kart,
    gun: ozet.bugun,
    gunKapandi: false,
    tempo: tempoHesapla(kart, simdi, ayarlar, ozet.bugun),
    antrenman: kart.metrik === ANTRENMAN_METRIGI ? antrenman : null,
  })
  const bos = ozet.gunlukKartlar.length === 0 && ozet.haftalikKartlar.length === 0

  return (
    <section className="flex flex-col gap-5">
      <ZincirOzeti ozet={ozet} />
      <HataKutusu hata={hata} />

      {bos && (
        <p className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 text-sm text-zinc-400">
          Bugün için aktif hedef yok. Hedefler sekmesinden başlangıç şablonlarını ekleyebilirsin.
        </p>
      )}

      {ozet.gunlukKartlar.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <h2 className="text-sm font-medium text-zinc-400">Günlük hedefler · {ozet.bugun}</h2>
          <ul className="flex flex-col gap-2.5">
            {ozet.gunlukKartlar.map((kart) => (
              <HedefKarti key={kart.hedefId} {...kartProps(kart)} />
            ))}
          </ul>
        </div>
      )}

      {ozet.haftalikKartlar.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <h2 className="text-sm font-medium text-zinc-400">Haftalık hedefler</h2>
          <ul className="flex flex-col gap-2.5">
            {ozet.haftalikKartlar.map((kart) => (
              <HedefKarti key={kart.hedefId} {...kartProps(kart)} />
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
