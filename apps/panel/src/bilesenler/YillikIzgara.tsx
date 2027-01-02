import {
  isoHaftaGunu,
  yillikIzgara,
  type DurumOzeti,
  type GunAnahtari,
  type IzgaraDurumu,
} from '@checkpaper/core'
import { useMemo } from 'react'

const AYLAR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']
const GUN_ADLARI = ['', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'] as const

const HUCRE: Record<IzgaraDurumu, string> = {
  tam: 'bg-isik-500',
  bronz: 'bg-bronz-600',
  kalkan: 'bg-gok-400',
  eksik: 'bg-mercan-500/60',
  notr: 'bg-gece-600/60',
  suruyor: 'bg-gece-700 outline outline-1 -outline-offset-1 outline-gece-200',
  once: 'bg-gece-800/60',
  gelecek: 'bg-transparent',
}

const ETIKET: Record<IzgaraDurumu, string> = {
  tam: 'Tam',
  bronz: 'Bronz',
  kalkan: 'Kalkan',
  eksik: 'Eksik',
  notr: 'Nötr',
  suruyor: 'Sürüyor',
  once: 'Hedef yoktu',
  gelecek: '',
}

const ACIKLAMA: Array<{
  ad: string
  durum: IzgaraDurumu
  sayi?: 'tam' | 'bronz' | 'kalkan' | 'eksik'
}> = [
  { ad: 'Tam', durum: 'tam', sayi: 'tam' },
  { ad: 'Bronz', durum: 'bronz', sayi: 'bronz' },
  { ad: 'Kalkan', durum: 'kalkan', sayi: 'kalkan' },
  { ad: 'Eksik', durum: 'eksik', sayi: 'eksik' },
  { ad: 'Nötr', durum: 'notr' },
]

/** Son 53 haftanın gün halkaları (pazartesi üstte). Bir güne tıklamak o günün düzenleme penceresini açar. */
export function YillikIzgara({
  ozet,
  gunSec,
}: {
  ozet: DurumOzeti
  gunSec: (gun: GunAnahtari) => void
}) {
  const izgara = useMemo(
    () => yillikIzgara(ozet.zincir.gunDurumlari, ozet.bugun),
    [ozet.zincir.gunDurumlari, ozet.bugun],
  )
  const sutun = izgara.haftalar.length

  return (
    <section
      aria-label="Yıllık ızgara"
      className="flex flex-col gap-2 rounded-2xl border border-gece-800 bg-gece-900 p-4"
    >
      <h2 className="text-sm font-medium text-gece-400">Son 53 hafta</h2>
      <div className="overflow-x-auto pb-1">
        <div className="min-w-[34rem]">
          <div
            className="mb-1 grid h-3 text-[10px] leading-none text-gece-500"
            style={{ gridTemplateColumns: `repeat(${sutun}, minmax(0, 1fr))` }}
          >
            {izgara.ayEtiketleri.map((e) => (
              <span
                key={e.sutun}
                className="whitespace-nowrap"
                style={{ gridColumnStart: e.sutun + 1 }}
              >
                {AYLAR[e.ay - 1]}
              </span>
            ))}
          </div>
          <div
            className="grid gap-0.5"
            style={{
              gridTemplateColumns: `repeat(${sutun}, minmax(0, 1fr))`,
              gridTemplateRows: 'repeat(7, auto)',
              gridAutoFlow: 'column',
            }}
          >
            {izgara.haftalar
              .flat()
              .map((g) =>
                g.durum === 'gelecek' ? (
                  <span key={g.gun} className="aspect-square" />
                ) : (
                  <button
                    key={g.gun}
                    type="button"
                    onClick={() => gunSec(g.gun)}
                    title={`${g.gun} ${GUN_ADLARI[isoHaftaGunu(g.gun)]} · ${ETIKET[g.durum]}`}
                    aria-label={`${g.gun}: ${ETIKET[g.durum]}`}
                    className={`aspect-square rounded-[2px] hover:outline hover:outline-1 hover:outline-gece-300 ${HUCRE[g.durum]}`}
                  />
                ),
              )}
          </div>
        </div>
      </div>
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gece-400">
        {ACIKLAMA.map((a) => (
          <li key={a.ad} className="flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-[2px] ${HUCRE[a.durum]}`} />
            {a.ad}
            {a.sayi !== undefined && (
              <span className="font-mono text-gece-500">{izgara.sayilar[a.sayi]}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
