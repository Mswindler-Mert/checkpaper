import type { DurumOzeti } from '@checkpaper/core'

export function ZincirOzeti({ ozet }: { ozet: DurumOzeti }) {
  const { zincir, kalkanNotu, haftaZinciri } = ozet
  return (
    <section
      aria-label="Zincir özeti"
      className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-zinc-500">Günlük zincir</p>
          <p className="text-3xl font-semibold text-zinc-100">
            {zincir.uzunluk} <span className="text-base font-normal text-zinc-400">gün</span>
          </p>
          <p className="text-sm text-emerald-300">{zincir.unvan}</p>
        </div>
        <div className="text-right text-xs text-zinc-400">
          <p>
            Sıradaki taş: <span className="font-mono text-zinc-200">{zincir.sonraki}</span> gün
          </p>
          <p>
            Gümüş kalkan: <span className="font-mono text-zinc-200">{zincir.hak}</span> / 2
          </p>
          <p>
            Kalkan bloğu: <span className="font-mono text-zinc-200">{zincir.blok}</span> / 7 tam gün
          </p>
          <p>
            Hafta zinciri: <span className="font-mono text-zinc-200">{haftaZinciri.uzunluk}</span>{' '}
            hafta
          </p>
        </div>
      </div>
      {kalkanNotu && (
        <p className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
          Kalkan kullanıldı: {kalkanNotu.gun} günü boş geçti ve otomatik olarak kapatıldı.
        </p>
      )}
    </section>
  )
}
