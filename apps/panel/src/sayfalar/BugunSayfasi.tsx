import type { DurumOzeti } from '@checkpaper/core'

import { HataKutusu } from '../bilesenler/HataKutusu.tsx'
import { HedefKarti } from '../bilesenler/HedefKarti.tsx'
import { ZincirOzeti } from '../bilesenler/ZincirOzeti.tsx'
import { useIsaretMutasyonlari } from '../kancalar/useIsaretMutasyonlari.ts'

export function BugunSayfasi({ ozet }: { ozet: DurumOzeti }) {
  const { hata } = useIsaretMutasyonlari()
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
              <HedefKarti key={kart.hedefId} kart={kart} gun={ozet.bugun} gunKapandi={false} />
            ))}
          </ul>
        </div>
      )}

      {ozet.haftalikKartlar.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <h2 className="text-sm font-medium text-zinc-400">Haftalık hedefler</h2>
          <ul className="flex flex-col gap-2.5">
            {ozet.haftalikKartlar.map((kart) => (
              <HedefKarti key={kart.hedefId} kart={kart} gun={ozet.bugun} gunKapandi={false} />
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
