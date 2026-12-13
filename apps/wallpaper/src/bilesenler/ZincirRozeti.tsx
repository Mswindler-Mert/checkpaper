import { kartTamamlandiMi, type DurumOzeti } from '@checkpaper/core'

import { KutlamaKatmani } from './KutlamaKatmani.tsx'

export function ZincirRozeti({ ozet, kutlaniyor }: { ozet: DurumOzeti; kutlaniyor: boolean }) {
  const { zincir, haftaZinciri, gunlukKartlar } = ozet
  const tamSayisi = gunlukKartlar.filter(kartTamamlandiMi).length
  const gunTam = ozet.gunHalkasi === 'tam'

  return (
    <section className="relative rounded-xl border border-white/10 bg-black/55 p-[0.85rem]">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[2.2rem] leading-none font-semibold text-zinc-100">{zincir.uzunluk}</p>
          <p className="mt-1 text-[0.85rem] text-emerald-300">{zincir.unvan}</p>
        </div>
        <div className="text-right font-mono text-[0.78rem] leading-[1.5] text-zinc-300">
          <p>🛡 {zincir.hak}/2 kalkan</p>
          <p>sıradaki: {zincir.sonraki}</p>
          <p>hafta zinciri: {haftaZinciri.uzunluk}</p>
        </div>
      </div>
      {gunlukKartlar.length > 0 && (
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/10 pt-[0.6rem]">
          <ul className="flex items-center gap-[0.3rem]" aria-label="Bugünkü hedefler">
            {gunlukKartlar.map((kart) =>
              kartTamamlandiMi(kart) ? (
                <li
                  key={`${kart.hedefId}-tam`}
                  className="pop h-[0.6rem] w-[0.6rem] rounded-full bg-emerald-400"
                />
              ) : (
                <li
                  key={`${kart.hedefId}-acik`}
                  className={`h-[0.6rem] w-[0.6rem] rounded-full ${
                    kart.sonuc === 'bronz' ? 'bg-amber-400' : 'bg-white/20'
                  }`}
                />
              ),
            )}
          </ul>
          {gunTam ? (
            <span key="tam" className="pop text-[0.85rem] font-semibold text-emerald-300">
              ✓ Gün tamam
            </span>
          ) : (
            <span className="text-[0.85rem] text-zinc-300">
              Bugün {tamSayisi}/{gunlukKartlar.length}
            </span>
          )}
        </div>
      )}
      {kutlaniyor && <KutlamaKatmani />}
    </section>
  )
}
