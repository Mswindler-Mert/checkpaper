import {
  durumOzeti,
  haftalikOzetHesapla,
  kartTamamlandiMi,
  siradakiAntrenmanMetni,
  tempoHesapla,
  type Girdi,
  type Kart,
} from '@checkpaper/core'
import { useEffect, useMemo, useState } from 'react'

import { DurumSatiri } from './bilesenler/DurumSatiri.tsx'
import { HaftaSeridi } from './bilesenler/HaftaSeridi.tsx'
import { HedefKarti } from './bilesenler/HedefKarti.tsx'
import { IsaretMenusu, type MenuKonumu } from './bilesenler/IsaretMenusu.tsx'
import { SaatBlogu } from './bilesenler/SaatBlogu.tsx'
import { SahneArkaplani } from './bilesenler/SahneArkaplani.tsx'
import { TamamlananlarKutusu } from './bilesenler/TamamlananlarKutusu.tsx'
import { YillikIzgara } from './bilesenler/YillikIzgara.tsx'
import { ZincirKutusu } from './bilesenler/ZincirKutusu.tsx'
import { halkaOrani, odakSec, type Odak } from './gorunum.ts'
import { useKutlama } from './kutlama/useKutlama.ts'
import { livelyAyarlariniAl, livelyAyarlariniDinle } from './lively.ts'
import type { IsaretGirdisi, IsaretSonucu } from './veri/istemci.ts'
import { useArkaplanVerisi } from './veri/useArkaplanVerisi.ts'

/** Görünüm dakikada bir ham veriden yeniden hesaplanır: 04:00'te gün çevrimdışıyken bile döner. */
const YENIDEN_HESAP_MS = 60_000

/** Antrenman hedefi (haftalık ya da günlük) sıradaki Push/Pull/Bacak bilgisini taşır. */
const ANTRENMAN_METRIGI = 'antrenman_sayisi'

/** Hedeflere sırayla verilen renkler (halka, ray ve kutu parıltısı aynı rengi kullanır). */
const HEDEF_RENKLERI = [
  '#fbbf24',
  '#818cf8',
  '#f472b6',
  '#34d399',
  '#22d3ee',
  '#a78bfa',
  '#fb7185',
  '#a3e635',
]

export function App() {
  const [ayarlar, setAyarlar] = useState(livelyAyarlariniAl)
  const [simdi, setSimdi] = useState(() => Date.now())

  useEffect(() => livelyAyarlariniDinle(setAyarlar), [])
  useEffect(() => {
    const zamanlayici = window.setInterval(() => setSimdi(Date.now()), YENIDEN_HESAP_MS)
    return () => window.clearInterval(zamanlayici)
  }, [])

  const { durum, girdi, alindi, saatSapmasi, isaretle } = useArkaplanVerisi(ayarlar)
  const hesap = useMemo(() => (girdi ? hesapla(girdi, simdi) : null), [girdi, simdi])

  // Sahne: solda saat + "şimdi" satırı, sağda cam kutular. Ölçüler rem tabanlı; kök boyut
  // `index.css`te ekrana göre ölçeklenir. Alt pay Windows görev çubuğunu korur.
  return (
    <main className="sahne" data-tema={ayarlar.tema}>
      <SahneArkaplani />
      <div className="sol-alan">
        <SaatBlogu odak={hesap?.odak ?? null} />
        <DurumSatiri durum={durum} alindi={alindi} simdi={simdi} saatSapmasi={saatSapmasi} />
      </div>
      {girdi && hesap && <Pano girdi={girdi} hesap={hesap} isaretle={isaretle} />}
    </main>
  )
}

interface Hesap {
  ozet: ReturnType<typeof durumOzeti>
  kartlar: Array<{ kart: Kart; tempo: ReturnType<typeof tempoHesapla> }>
  odak: Odak | null
  zaman: Date
}

function hesapla(girdi: Girdi, simdi: number): Hesap {
  const zaman = new Date(simdi)
  const ozet = durumOzeti(girdi, zaman)
  const kartlar = [...ozet.gunlukKartlar, ...ozet.haftalikKartlar]
    .filter((k) => k.arkaplandaGoster)
    .map((kart) => ({ kart, tempo: tempoHesapla(kart, zaman, girdi.ayarlar) }))
  const odak = odakSec(kartlar.filter((o) => o.kart.periyot === 'gunluk'))
  return { ozet, kartlar, odak, zaman }
}

function Pano({
  girdi,
  hesap,
  isaretle,
}: {
  girdi: Girdi
  hesap: Hesap
  isaretle: (isaretler: IsaretGirdisi[]) => Promise<IsaretSonucu>
}) {
  const { ozet, kartlar } = hesap
  const [acikMenu, setAcikMenu] = useState<{ kart: Kart; konum: MenuKonumu } | null>(null)
  const kutlama = useKutlama(ozet)
  const antrenman = siradakiAntrenmanMetni(ozet.siradakiAntrenman, ozet.bugun)
  const hafta = useMemo(
    () => haftalikOzetHesapla(girdi, ozet.bugun, ozet.bugun),
    [girdi, ozet.bugun],
  )

  const renkler = new Map(
    kartlar.map((o, i) => [o.kart.hedefId, HEDEF_RENKLERI[i % HEDEF_RENKLERI.length]!]),
  )
  const halkalar = kartlar
    .filter((o) => o.kart.periyot === 'gunluk')
    .map((o) => ({
      hedefId: o.kart.hedefId,
      renk: renkler.get(o.kart.hedefId)!,
      oran: halkaOrani(o.kart),
    }))
  const acik = kartlar.filter((o) => !kartTamamlandiMi(o.kart))
  const biten = kartlar.filter((o) => kartTamamlandiMi(o.kart)).map((o) => o.kart)

  const kartSec = (kart: Kart, konum: MenuKonumu) => {
    setAcikMenu((onceki) => (onceki?.kart.hedefId === kart.hedefId ? null : { kart, konum }))
  }

  const menuKart = acikMenu
    ? kartlar.find((o) => o.kart.hedefId === acikMenu.kart.hedefId)?.kart
    : undefined

  return (
    <div className="sag-alan">
      <ul className="bento">
        <ZincirKutusu ozet={ozet} halkalar={halkalar} kutlaniyor={kutlama.gun} />
        {kartlar.length === 0 && (
          <li className="cam hedef-kutusu bos-not">Hedef yok. Panelden bir hedef ekle.</li>
        )}
        {acik.map(({ kart, tempo }, i) => (
          <HedefKarti
            key={kart.hedefId}
            kart={kart}
            tempo={tempo}
            renk={renkler.get(kart.hedefId)!}
            antrenman={kart.metrik === ANTRENMAN_METRIGI ? antrenman : null}
            kutlaniyor={kutlama.kartlar.has(kart.hedefId)}
            sira={i}
            onSec={kartSec}
          />
        ))}
        {biten.length > 0 && (
          <TamamlananlarKutusu
            kartlar={biten}
            renkler={renkler}
            kutlananlar={kutlama.kartlar}
            onSec={kartSec}
          />
        )}
      </ul>
      <section className="cam alt-serit">
        <HaftaSeridi gunler={hafta.gunler} bugun={ozet.bugun} />
        <YillikIzgara ozet={ozet} />
      </section>
      {acikMenu && menuKart && (
        <IsaretMenusu
          key={menuKart.hedefId}
          kart={menuKart}
          bugun={ozet.bugun}
          renk={renkler.get(menuKart.hedefId) ?? '#a5b4fc'}
          konum={acikMenu.konum}
          isaretle={isaretle}
          kapat={() => setAcikMenu(null)}
        />
      )}
    </div>
  )
}
