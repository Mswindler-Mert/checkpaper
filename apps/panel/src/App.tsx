import { CevrimdisiSeridi } from './bilesenler/CevrimdisiSeridi.tsx'
import { GeriAlCubugu } from './bilesenler/GeriAlCubugu.tsx'
import { HataKutusu } from './bilesenler/HataKutusu.tsx'
import { Kabuk, SayfaBasligi } from './bilesenler/Kabuk.tsx'
import { useBugun } from './kancalar/useBugun.ts'
import { useDurumOzeti } from './kancalar/useDurumOzeti.ts'
import { useGirdi } from './kancalar/useGirdi.ts'
import { OturumSaglayici } from './oturum/OturumSaglayici.tsx'
import { AnalizSayfasi } from './sayfalar/AnalizSayfasi.tsx'
import { AyarlarSayfasi } from './sayfalar/AyarlarSayfasi.tsx'
import { BugunSayfasi } from './sayfalar/BugunSayfasi.tsx'
import { CihazlarSayfasi } from './sayfalar/CihazlarSayfasi.tsx'
import { DerslerSayfasi } from './sayfalar/DerslerSayfasi.tsx'
import { GecmisSayfasi } from './sayfalar/GecmisSayfasi.tsx'
import { GorevlerSayfasi } from './sayfalar/GorevlerSayfasi.tsx'
import { HedeflerSayfasi } from './sayfalar/HedeflerSayfasi.tsx'
import { OzetSayfasi } from './sayfalar/OzetSayfasi.tsx'
import { supabase } from './supabase.ts'
import { GORUNUMLER, useKonum } from './yonlendirme.ts'

export function App() {
  if (!supabase) {
    return (
      <main className="mx-auto flex min-h-svh max-w-md flex-col justify-center gap-4 p-6">
        <h1 className="text-2xl font-semibold tracking-tight">Checkpaper</h1>
        <p className="rounded-xl border border-bronz-500/40 bg-bronz-500/10 p-4 text-sm text-bronz-200">
          Supabase ayarı eksik. <code>.env.example</code> dosyasını <code>.env.local</code> olarak
          kopyalayıp URL ve publishable key değerlerini girin.
        </p>
      </main>
    )
  }

  return (
    <OturumSaglayici>
      <PanelIcerigi />
    </OturumSaglayici>
  )
}

function PanelIcerigi() {
  const konum = useKonum()
  const { sayfa, gorunum } = konum
  const { girdi, ayarlarSatiriVarMi, yukleniyor, hata, yenile } = useGirdi()
  const { bugun, simdi } = useBugun(girdi.ayarlar, girdi.oturumlar)
  const ozet = useDurumOzeti(girdi, simdi)

  return (
    <Kabuk sayfa={sayfa}>
      <CevrimdisiSeridi />
      {hata !== null && (
        <div className="mb-4">
          <HataKutusu hata={hata} tekrarDene={yenile} />
        </div>
      )}

      {yukleniyor ? (
        <p className="text-sm text-gece-400">Veriler yükleniyor…</p>
      ) : sayfa === 'bugun' ? (
        <BugunSayfasi
          ozet={ozet}
          metrikler={girdi.metrikler}
          ayarlar={girdi.ayarlar}
          simdi={simdi}
        />
      ) : (
        <div className="mx-auto max-w-4xl">
          {sayfa === 'plan' && (
            <>
              <SayfaBasligi baslik="Plan" konum={konum} gorunumler={GORUNUMLER.plan} />
              {gorunum === 'dersler' ? (
                <DerslerSayfasi simdi={simdi} saatDilimi={girdi.ayarlar.saatDilimi} />
              ) : (
                <GorevlerSayfasi bugun={bugun} simdi={simdi} ayarlar={girdi.ayarlar} />
              )}
            </>
          )}
          {sayfa === 'hedefler' && (
            <>
              <SayfaBasligi baslik="Hedefler" konum={konum} />
              <HedeflerSayfasi hedefler={girdi.hedefler} surumler={girdi.surumler} bugun={bugun} />
            </>
          )}
          {sayfa === 'gecmis' && (
            <>
              <SayfaBasligi baslik="Geçmiş" konum={konum} gorunumler={GORUNUMLER.gecmis} />
              {gorunum === 'gunler' && <GecmisSayfasi girdi={girdi} ozet={ozet} bugun={bugun} />}
              {gorunum === 'analiz' && <AnalizSayfasi girdi={girdi} bugun={bugun} />}
              {gorunum === 'ozet' && <OzetSayfasi girdi={girdi} bugun={bugun} />}
            </>
          )}
          {sayfa === 'ayarlar' && (
            <>
              <SayfaBasligi baslik="Ayarlar" konum={konum} gorunumler={GORUNUMLER.ayarlar} />
              {gorunum === 'cihazlar' ? (
                <CihazlarSayfasi />
              ) : (
                <AyarlarSayfasi
                  key={`${girdi.ayarlar.gunBaslangici}-${girdi.ayarlar.uyanikBaslangic}-${girdi.ayarlar.uyanikBitis}-${girdi.ayarlar.geceBaslangici}-${girdi.ayarlar.geceTasmasiBaslangic ?? ''}`}
                  mevcutAyarlar={girdi.ayarlar}
                  satirVarMi={ayarlarSatiriVarMi}
                />
              )}
            </>
          )}
        </div>
      )}
      <GeriAlCubugu />
    </Kabuk>
  )
}
