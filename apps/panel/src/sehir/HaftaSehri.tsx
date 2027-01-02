import { ayYolu, type GunIsi, type SehirGunu } from './gunIsi.ts'

/** Bina yükseklikleri (yüzde): gerçek bir silüet gibi inişli çıkışlı, bugünün binası en yüksek. */
const YUKSEKLIK = [58, 76, 50, 82, 64, 54] as const

/** Gün ilerledikçe dolan ay: bitenin toplama oranı. */
export function Ay({ isler }: { isler: GunIsi }) {
  const oran = isler.toplam === 0 ? 0 : isler.biten / isler.toplam
  return (
    <svg aria-hidden="true" viewBox="-32 -32 64 64" className="size-16 shrink-0 sm:size-20">
      <circle r="30" fill="#1d4a83" />
      <path d={ayYolu(oran, 30)} fill="#ffe9ad" />
      {oran > 0.5 && (
        <g fill="#f0cd78">
          <circle cx="12" cy="-10" r="4" />
          <circle cx="16" cy="9" r="2.6" />
        </g>
      )}
    </svg>
  )
}

export function HaftaSehri({ gunler, isler }: { gunler: readonly SehirGunu[]; isler: GunIsi }) {
  return (
    <div
      role="img"
      aria-label={`Son yedi gün. Bugün ${isler.toplam} işten ${isler.biten} tanesi bitti.`}
      className="flex h-36 items-stretch gap-1.5 sm:h-44 sm:gap-2.5"
    >
      {gunler.map((g, i) => (
        <div key={g.gun} className="flex min-w-0 flex-1 flex-col justify-end">
          <div
            className="min-h-0 rounded-t-lg bg-gece-900 p-1.5 sm:p-2"
            style={{ height: `${g.bugun ? 100 : YUKSEKLIK[i % YUKSEKLIK.length]}%` }}
          >
            <div
              className={`grid max-h-full content-start gap-1 [direction:ltr] ${
                g.pencere > 10 ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              {Array.from({ length: g.pencere }, (_, k) => {
                // Işıklar alttan yukarı yanar.
                const yanik = k >= g.pencere - g.yanan
                return (
                  <span
                    key={k}
                    className={`h-3.5 rounded-[3px] transition-colors duration-700 motion-reduce:transition-none sm:h-4.5 ${
                      yanik ? (g.halka === 'kalkan' ? 'bg-gok-400' : 'bg-isik-500') : 'bg-gece-800'
                    }`}
                  />
                )
              })}
            </div>
          </div>
          <span
            className={`pt-1 text-center text-xs font-bold ${
              g.bugun ? 'text-isik-500' : 'text-gece-400'
            }`}
          >
            {g.harf}
          </span>
        </div>
      ))}
    </div>
  )
}
