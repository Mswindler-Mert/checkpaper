import type { HaftalikOzetGunu, Halka } from '@checkpaper/core'
import { memo } from 'react'

const GUN_ADLARI = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz']

const RENK: Partial<Record<Halka, string>> = {
  tam: '#34d399',
  bronz: '#d08a54',
  kalkan: '#7dd3fc',
  yok: '#f87171',
}

const R = 13
const CEVRE = 2 * Math.PI * R

/** Bu haftanın günleri küçük halkalar olarak: tam, bronz, kalkan, boş; bugün sürüyorsa kesikli. */
export const HaftaSeridi = memo(function HaftaSeridi({
  gunler,
  bugun,
}: {
  gunler: HaftalikOzetGunu[]
  bugun: string
}) {
  return (
    <ul className="hafta-seridi" aria-label="Bu hafta">
      {gunler.map((g, i) => {
        const bugunMu = g.gun === bugun
        const renk = g.halka && !g.devam ? RENK[g.halka] : undefined
        return (
          <li key={g.gun} className={bugunMu ? 'bugun' : undefined}>
            <svg viewBox="0 0 34 34">
              <circle
                cx="17"
                cy="17"
                r={R}
                fill="none"
                stroke="rgb(255 255 255 / 0.18)"
                strokeWidth="4"
              />
              {renk && (
                <circle
                  cx="17"
                  cy="17"
                  r={R}
                  fill="none"
                  stroke={renk}
                  data-halka={g.halka}
                  strokeWidth="4"
                  strokeDasharray={g.halka === 'kalkan' ? '4 3' : undefined}
                  strokeOpacity={g.halka === 'yok' ? 0.55 : 1}
                />
              )}
              {g.devam && (
                <circle
                  cx="17"
                  cy="17"
                  r={R}
                  fill="none"
                  stroke="rgb(255 255 255 / 0.85)"
                  strokeWidth="2"
                  strokeDasharray={`${CEVRE / 16} ${CEVRE / 16}`}
                />
              )}
            </svg>
            {GUN_ADLARI[i]}
          </li>
        )
      })}
    </ul>
  )
})
