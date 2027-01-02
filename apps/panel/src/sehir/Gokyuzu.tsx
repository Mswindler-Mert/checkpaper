import { memo } from 'react'

/** x%, y% ve yarıçap. Yerleri sabit; sol üstte yıldız yok, başlıktaki harflerin noktası sanılıyordu. */
const YILDIZLAR: readonly (readonly [number, number, number])[] = [
  [1.5, 19, 2.6],
  [7, 9, 1.6],
  [2, 41, 2],
  [3.5, 55, 1.6],
  [34, 7, 2],
  [46, 14, 2.6],
  [50, 19, 2],
  [53, 11, 1.6],
  [55, 33, 2.6],
  [60, 39, 2],
  [66, 26, 1.6],
  [70, 14, 1.6],
  [74, 16, 2.6],
  [77, 36, 2],
  [81, 24, 2],
  [86, 33, 1.6],
  [90, 9, 2],
  [93, 29, 1.6],
  [96, 13, 2.6],
  [98, 32, 1.6],
  [96.5, 46, 2],
  [98.5, 58, 1.6],
]

/** Bütün ekranların arkasındaki sabit yıldızlar; şehir `Sehir`de. Süs olduğu için okunmaz. */
export const Gokyuzu = memo(function Gokyuzu() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <svg className="absolute inset-0 size-full">
        {YILDIZLAR.map(([x, y, r]) => (
          <circle key={`${x}-${y}`} cx={`${x}%`} cy={`${y}%`} r={r} fill="#7fa6d8" />
        ))}
      </svg>
    </div>
  )
})
