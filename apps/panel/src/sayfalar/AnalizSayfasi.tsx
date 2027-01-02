import type { Girdi, GunAnahtari } from '@checkpaper/core'

import { AnalizPanosu } from '../bilesenler/AnalizPanosu.tsx'
import { uzunTarihMetni } from '../bilesenler/gorevMetni.ts'

/** Hayat ELO'su, haftalık akıllı kota planlayıcı ve korelasyon/uyku içgörüleri sayfası. */
export function AnalizSayfasi({ girdi, bugun }: { girdi: Girdi; bugun: GunAnahtari }) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-gece-400">
          Analiz · Hayat ELO&apos;su &amp; Haftalık Plan
        </h2>
        <span className="text-sm text-gece-400">{uzunTarihMetni(bugun)}</span>
      </div>
      <AnalizPanosu girdi={girdi} bugun={bugun} />
    </section>
  )
}
