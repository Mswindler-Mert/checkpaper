import { yillikIzgara, type DurumOzeti, type IzgaraDurumu } from '@checkpaper/core'
import { memo, useMemo } from 'react'

const AYLAR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']

const HUCRE: Record<IzgaraDurumu, string> = {
  tam: 'bg-emerald-400',
  bronz: 'bg-amber-600',
  kalkan: 'bg-sky-400',
  eksik: 'bg-rose-500/80',
  notr: 'bg-zinc-400/55',
  suruyor: 'bg-white/30 outline outline-1 -outline-offset-1 outline-white/90',
  once: 'bg-white/[0.09]',
  gelecek: 'bg-transparent',
}

/** Son 53 haftanın gün halkaları (pazartesi üstte). Statik: animasyon ve etkileşim yok. */
export const YillikIzgara = memo(function YillikIzgara({ ozet }: { ozet: DurumOzeti }) {
  const izgara = useMemo(
    () => yillikIzgara(ozet.zincir.gunDurumlari, ozet.bugun),
    [ozet.zincir.gunDurumlari, ozet.bugun],
  )
  const sutun = izgara.haftalar.length

  return (
    <section aria-label="Yıllık ızgara" className="min-w-0 flex-1">
      <div
        className="mb-[0.3rem] grid h-[0.9rem] text-[0.7rem] leading-none font-medium text-white/75"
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
        className="grid gap-[0.12rem]"
        style={{
          gridTemplateColumns: `repeat(${sutun}, minmax(0, 1fr))`,
          gridTemplateRows: 'repeat(7, auto)',
          gridAutoFlow: 'column',
        }}
      >
        {izgara.haftalar.flat().map((g) => (
          <span
            key={g.gun}
            data-izgara={g.durum}
            className={`aspect-square rounded-[0.1rem] ${HUCRE[g.durum]}`}
          />
        ))}
      </div>
    </section>
  )
})
