import {
  durumOzeti,
  siradakiAntrenmanMetni,
  tempoHesapla,
  type Girdi,
  type Kart,
} from '@checkpaper/core'
import { useEffect, useMemo, useState } from 'react'

import { DurumSatiri } from './bilesenler/DurumSatiri.tsx'
import { HedefKarti } from './bilesenler/HedefKarti.tsx'
import { KalkanNotu } from './bilesenler/KalkanNotu.tsx'
import { YillikIzgara } from './bilesenler/YillikIzgara.tsx'
import { ZincirRozeti } from './bilesenler/ZincirRozeti.tsx'
import { useKutlama } from './kutlama/useKutlama.ts'
import { livelyAyarlariniAl, livelyAyarlariniDinle } from './lively.ts'
import { useArkaplanVerisi } from './veri/useArkaplanVerisi.ts'

/** Görünüm dakikada bir ham veriden yeniden hesaplanır: 04:00'te gün çevrimdışıyken bile döner. */
const YENIDEN_HESAP_MS = 60_000

/** Antrenman hedefi (haftalık ya da günlük) sıradaki Push/Pull/Bacak bilgisini taşır. */
const ANTRENMAN_METRIGI = 'antrenman_sayisi'

export function App() {
  const [ayarlar, setAyarlar] = useState(livelyAyarlariniAl)
  const [simdi, setSimdi] = useState(() => Date.now())

  useEffect(() => livelyAyarlariniDinle(setAyarlar), [])
  useEffect(() => {
    const zamanlayici = window.setInterval(() => setSimdi(Date.now()), YENIDEN_HESAP_MS)
    return () => window.clearInterval(zamanlayici)
  }, [])

  const { durum, girdi, alindi, saatSapmasi } = useArkaplanVerisi(ayarlar)

  // Düzen: sağa yaslı tek sütun. Alt boşluk Windows görev çubuğunu (1080p/1440p) korur; yazı ve
  // boşluklar `index.css`teki kök boyutla ekrana göre ölçeklenir.
  return (
    <main className="flex h-svh items-end justify-end px-[max(2.5rem,3vw)] pt-[3vh] pb-(--alt-pay)">
      <section className="flex max-h-full min-h-0 w-[32rem] max-w-full flex-col gap-[0.65rem]">
        {girdi ? <Pano girdi={girdi} simdi={simdi} /> : <Baslik />}
        <DurumSatiri durum={durum} alindi={alindi} simdi={simdi} saatSapmasi={saatSapmasi} />
      </section>
    </main>
  )
}

function Baslik() {
  return <h1 className="text-xl font-semibold text-zinc-100">Checkpaper</h1>
}

function Pano({ girdi, simdi }: { girdi: Girdi; simdi: number }) {
  const ozet = useMemo(() => durumOzeti(girdi, new Date(simdi)), [girdi, simdi])
  const kutlama = useKutlama(ozet)
  const gosterilen = (k: { arkaplandaGoster: boolean }) => k.arkaplandaGoster
  const kartlar: Kart[] = [
    ...ozet.gunlukKartlar.filter(gosterilen),
    ...ozet.haftalikKartlar.filter(gosterilen),
  ]
  const antrenman = siradakiAntrenmanMetni(ozet.siradakiAntrenman, ozet.bugun)
  const zaman = new Date(simdi)

  return (
    <>
      <ZincirRozeti ozet={ozet} kutlaniyor={kutlama.gun} />
      {ozet.kalkanNotu && <KalkanNotu gun={ozet.kalkanNotu.gun} />}
      {kartlar.length === 0 ? (
        <p className="rounded-xl border border-white/10 bg-black/55 p-3 text-[0.95rem] text-zinc-300">
          Hedef yok. Panelden bir hedef ekle.
        </p>
      ) : (
        <ul className="flex min-h-0 flex-col gap-[0.5rem] overflow-hidden">
          {kartlar.map((kart, i) => (
            <HedefKarti
              key={kart.hedefId}
              kart={kart}
              tempo={tempoHesapla(kart, zaman, girdi.ayarlar)}
              antrenman={kart.metrik === ANTRENMAN_METRIGI ? antrenman : null}
              kutlaniyor={kutlama.kartlar.has(kart.hedefId)}
              sira={i}
            />
          ))}
        </ul>
      )}
      <YillikIzgara ozet={ozet} />
    </>
  )
}
