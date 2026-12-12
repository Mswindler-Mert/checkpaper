import type { DurumOzeti } from '@checkpaper/core'

export function ZincirRozeti({ ozet }: { ozet: DurumOzeti }) {
  const { zincir, haftaZinciri } = ozet
  return (
    <section className="rounded-xl border border-white/10 bg-black/40 p-3 backdrop-blur">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-3xl font-semibold leading-none text-zinc-100">{zincir.uzunluk}</p>
          <p className="mt-1 text-xs text-emerald-300">{zincir.unvan}</p>
        </div>
        <div className="text-right font-mono text-[11px] leading-5 text-zinc-400">
          <p>🛡 {zincir.hak}/2 kalkan</p>
          <p>sıradaki: {zincir.sonraki}</p>
          <p>hafta zinciri: {haftaZinciri.uzunluk}</p>
        </div>
      </div>
    </section>
  )
}
