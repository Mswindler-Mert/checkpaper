import { durumOzeti, type Girdi } from '@checkpaper/core'
import { useEffect, useMemo, useState } from 'react'

import { DurumSatiri } from './bilesenler/DurumSatiri.tsx'
import { HedefKarti } from './bilesenler/HedefKarti.tsx'
import { KalkanNotu } from './bilesenler/KalkanNotu.tsx'
import { ZincirRozeti } from './bilesenler/ZincirRozeti.tsx'
import { livelyAyarlariniAl, livelyAyarlariniDinle } from './lively.ts'
import { useArkaplanVerisi } from './veri/useArkaplanVerisi.ts'

/** Görünüm dakikada bir ham veriden yeniden hesaplanır: 04:00'te gün çevrimdışıyken bile döner. */
const YENIDEN_HESAP_MS = 60_000

export function App() {
  const [ayarlar, setAyarlar] = useState(livelyAyarlariniAl)
  const [simdi, setSimdi] = useState(() => Date.now())

  useEffect(() => livelyAyarlariniDinle(setAyarlar), [])
  useEffect(() => {
    const zamanlayici = window.setInterval(() => setSimdi(Date.now()), YENIDEN_HESAP_MS)
    return () => window.clearInterval(zamanlayici)
  }, [])

  const { durum, girdi, alindi, saatSapmasi } = useArkaplanVerisi(ayarlar)

  return (
    <main className="flex h-svh items-end justify-end p-10">
      <section className="flex max-h-full w-80 flex-col gap-3 overflow-hidden">
        {girdi ? <Pano girdi={girdi} simdi={simdi} /> : <Baslik />}
        <DurumSatiri durum={durum} alindi={alindi} simdi={simdi} saatSapmasi={saatSapmasi} />
      </section>
    </main>
  )
}

function Baslik() {
  return <h1 className="text-lg font-semibold text-zinc-100">Checkpaper</h1>
}

function Pano({ girdi, simdi }: { girdi: Girdi; simdi: number }) {
  const ozet = useMemo(() => durumOzeti(girdi, new Date(simdi)), [girdi, simdi])
  const gosterilen = (k: { arkaplandaGoster: boolean }) => k.arkaplandaGoster
  const gunluk = ozet.gunlukKartlar.filter(gosterilen)
  const haftalik = ozet.haftalikKartlar.filter(gosterilen)

  return (
    <>
      <ZincirRozeti ozet={ozet} />
      {ozet.kalkanNotu && <KalkanNotu gun={ozet.kalkanNotu.gun} />}
      {gunluk.length + haftalik.length === 0 ? (
        <p className="rounded-xl border border-white/10 bg-black/40 p-3 text-sm text-zinc-400 backdrop-blur">
          Hedef yok. Panelden bir hedef ekle.
        </p>
      ) : (
        <ul className="flex flex-col gap-2 overflow-y-auto">
          {[...gunluk, ...haftalik].map((kart) => (
            <HedefKarti key={kart.hedefId} kart={kart} />
          ))}
        </ul>
      )}
    </>
  )
}
