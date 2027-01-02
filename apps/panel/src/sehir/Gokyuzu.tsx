import { memo } from 'react'

/** x%, y% ve yarıçap. Yerleri sabit: her açılışta aynı gökyüzü. */
const YILDIZLAR: readonly (readonly [number, number, number])[] = [
  [1.5, 19, 2.6],
  [7, 9, 1.6],
  [13, 27, 2],
  [21, 12, 1.6],
  [28, 31, 2],
  [34, 7, 2],
  [39, 22, 1.6],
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
]

/** Bütün ekranların arkasındaki sabit gece: yıldızlar ve uzaktaki binalar. Süs olduğu için okunmaz. */
export const Gokyuzu = memo(function Gokyuzu() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <svg className="absolute inset-0 size-full">
        {YILDIZLAR.map(([x, y, r]) => (
          <circle key={`${x}-${y}`} cx={`${x}%`} cy={`${y}%`} r={r} fill="#7fa6d8" />
        ))}
      </svg>
      <svg
        className="absolute bottom-0 left-1/2 h-[46vh] min-w-full -translate-x-1/2"
        viewBox="0 380 1360 362"
        preserveAspectRatio="xMidYMax slice"
      >
        <path
          fill="#183f73"
          d="M-10 742V417H43V476H115V375H176V432H252V418H330V415H372V376H410V459H478V463H551V401H601V423H669V432H742V411H805V463H852V473H930V443H1001V407H1039V472H1081V487H1156V393H1213V387H1252V432H1307V400H1383V742Z"
        />
        <path
          fill="#14355f"
          d="M-10 742V477H65V537H128V571H185V444H252V552H327V562H394V475H486V457H542V464H634V529H690V559H751V539H804V556H882V474H977V546H1073V520H1137V515H1226V465H1318V504H1369V471H1428V742Z"
        />
      </svg>
    </div>
  )
})
