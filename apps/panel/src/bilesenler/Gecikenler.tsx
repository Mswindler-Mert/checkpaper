import { gecikmeNedeni, gunEkle, type Gorev, type GunAnahtari } from '@checkpaper/core'
import { useState } from 'react'

import { geciciGorevMi } from '../kancalar/gorevMutasyonlari.ts'
import { IsSatiri, Onay } from './IsSatiri.tsx'
import { gecikmeMetni } from './gorevMetni.ts'

const ikincilDugme =
  'min-h-11 rounded-xl bg-gece-800 px-3.5 text-sm font-semibold text-gece-100 hover:bg-gece-700 disabled:cursor-not-allowed disabled:opacity-40'

/** Gecikenler tek satırda durur; hepsi tek dokunuşla yarına alınır ya da açılıp tek tek toparlanır. */
export function Gecikenler({
  gorevler,
  bugun,
  simdi,
  bitir,
  sil,
  duzenle,
  tasi,
}: {
  gorevler: readonly Gorev[]
  bugun: GunAnahtari
  simdi: Date
  bitir: (gorev: Gorev) => void
  sil: (gorev: Gorev) => void
  duzenle: (gorev: Gorev) => void
  tasi: (gorevler: readonly Gorev[], gun: GunAnahtari) => void
}) {
  const [acik, setAcik] = useState(false)
  const yarin = gunEkle(bugun, 1)
  const tasinabilir = gorevler.filter((g) => !geciciGorevMi(g.id))
  return (
    <div className="rounded-xl bg-mercan-950 p-2 pl-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={acik}
          onClick={() => setAcik((a) => !a)}
          className="min-h-11 flex-1 rounded-lg text-left text-lg font-bold text-mercan-300"
        >
          {gorevler.length} iş gecikti
          <span className="ml-2 text-sm font-semibold text-mercan-200">
            {acik ? 'Kapat' : 'Göster'}
          </span>
        </button>
        <button
          type="button"
          disabled={tasinabilir.length === 0}
          onClick={() => tasi(tasinabilir, yarin)}
          className={ikincilDugme}
        >
          {gorevler.length === 1 ? 'Yarına al' : 'Hepsini yarına al'}
        </button>
      </div>
      {acik && (
        <ul className="flex flex-col pr-2">
          {gorevler.map((g) => {
            const gecici = geciciGorevMi(g.id)
            const neden = gecikmeNedeni(g, bugun, simdi)
            return (
              <li key={g.id} className="flex flex-col pb-2 sm:flex-row sm:items-center sm:gap-3">
                <div className="min-w-0 flex-1">
                  <IsSatiri
                    onay={
                      <Onay
                        yanik={false}
                        etiket={g.baslik}
                        {...(gecici ? {} : { onClick: () => bitir(g) })}
                      />
                    }
                    baslik={g.baslik}
                    bilgi={[
                      gecici ? 'kaydediliyor' : '',
                      g.isAdi.trim(),
                      neden ? gecikmeMetni(neden).toLowerCase() : '',
                    ]
                      .filter((b) => b !== '')
                      .join(' · ')}
                    {...(gecici ? {} : { onClick: () => duzenle(g) })}
                  />
                </div>
                <div className="flex gap-2 pl-13 sm:pl-0">
                  <button
                    type="button"
                    disabled={gecici}
                    onClick={() => tasi([g], bugun)}
                    className={ikincilDugme}
                  >
                    Bugüne al
                  </button>
                  {gorevler.length > 1 && (
                    <button
                      type="button"
                      disabled={gecici}
                      onClick={() => tasi([g], yarin)}
                      className={ikincilDugme}
                    >
                      Yarına al
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={gecici}
                    onClick={() => sil(g)}
                    className="min-h-11 rounded-xl px-3 text-sm font-semibold text-mercan-300 hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Sil
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
