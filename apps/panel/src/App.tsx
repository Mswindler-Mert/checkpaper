import { HataKutusu } from './bilesenler/HataKutusu.tsx'
import { Kabuk } from './bilesenler/Kabuk.tsx'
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
import { useSayfaYolu } from './yonlendirme.ts'

export function App() {
  if (!supabase) {
    return (
      <main className="mx-auto flex min-h-svh max-w-md flex-col justify-center gap-4 p-6">
        <h1 className="text-2xl font-semibold tracking-tight">Checkpaper</h1>
        <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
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
  const [aktifYol, yolaGit] = useSayfaYolu()
  const { girdi, ayarlarSatiriVarMi, yukleniyor, hata, yenile } = useGirdi()
  const { bugun, simdi } = useBugun(girdi.ayarlar, girdi.oturumlar)
  const ozet = useDurumOzeti(girdi, simdi)

  return (
    <Kabuk aktifYol={aktifYol} yolaGit={yolaGit} bugun={bugun}>
      {hata !== null && (
        <div className="mb-4">
          <HataKutusu hata={hata} tekrarDene={yenile} />
        </div>
      )}

      {yukleniyor ? (
        <p className="text-sm text-zinc-400">Veriler yükleniyor…</p>
      ) : (
        <>
          {aktifYol === 'ayarlar' && (
            <AyarlarSayfasi
              key={`${girdi.ayarlar.gunBaslangici}-${girdi.ayarlar.uyanikBaslangic}-${girdi.ayarlar.uyanikBitis}-${girdi.ayarlar.geceBaslangici}-${girdi.ayarlar.geceTasmasiBaslangic ?? ''}`}
              mevcutAyarlar={girdi.ayarlar}
              satirVarMi={ayarlarSatiriVarMi}
            />
          )}
          {aktifYol === 'hedefler' && (
            <HedeflerSayfasi hedefler={girdi.hedefler} surumler={girdi.surumler} bugun={bugun} />
          )}
          {aktifYol === 'bugun' && (
            <BugunSayfasi ozet={ozet} ayarlar={girdi.ayarlar} simdi={simdi} />
          )}
          {aktifYol === 'gorevler' && (
            <GorevlerSayfasi bugun={bugun} simdi={simdi} ayarlar={girdi.ayarlar} />
          )}
          {aktifYol === 'dersler' && (
            <DerslerSayfasi simdi={simdi} saatDilimi={girdi.ayarlar.saatDilimi} />
          )}
          {aktifYol === 'gecmis' && <GecmisSayfasi girdi={girdi} ozet={ozet} bugun={bugun} />}
          {aktifYol === 'analiz' && <AnalizSayfasi girdi={girdi} bugun={bugun} />}
          {aktifYol === 'ozet' && <OzetSayfasi girdi={girdi} bugun={bugun} />}
          {aktifYol === 'cihazlar' && <CihazlarSayfasi />}
        </>
      )}
    </Kabuk>
  )
}
