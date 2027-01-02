import type { DurumOzeti } from '@checkpaper/core'

import { uzunTarihMetni } from './gorevMetni.ts'

export function ZincirOzeti({ ozet }: { ozet: DurumOzeti }) {
  const { zincir, kalkanNotu, haftaZinciri } = ozet
  return (
    <section
      aria-label="Zincir özeti"
      className="flex flex-col gap-3 rounded-2xl border border-gece-800 bg-gece-900 p-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-gece-500">Günlük zincir</p>
          <p className="text-3xl font-semibold text-gece-100">
            {zincir.uzunluk} <span className="text-base font-normal text-gece-400">gün</span>
          </p>
          <p className="text-sm text-isik-300">{zincir.unvan}</p>
        </div>
        <div className="text-right text-xs text-gece-400">
          <p>
            Sıradaki taş: <span className="font-mono text-gece-200">{zincir.sonraki}</span> gün
          </p>
          <p>
            Gümüş kalkan: <span className="font-mono text-gece-200">{zincir.hak}</span> / 2
          </p>
          <p>
            Kalkan bloğu: <span className="font-mono text-gece-200">{zincir.blok}</span> / 7 tam gün
          </p>
          <p>
            Hafta zinciri: <span className="font-mono text-gece-200">{haftaZinciri.uzunluk}</span>{' '}
            hafta
          </p>
        </div>
      </div>
      {kalkanNotu && (
        <p className="rounded-lg border border-gok-500/30 bg-gok-500/10 px-3 py-2 text-xs text-gok-200">
          Kalkan kullanıldı: {uzunTarihMetni(kalkanNotu.gun)} boş geçti, zincir kırılmadı.
        </p>
      )}
    </section>
  )
}
