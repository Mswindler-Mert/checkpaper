/** Öndeki binalar: soldan uzaklık, genişlik, yükseklik. Panel ve telefondaki şehirle aynı dizi. */
const BINALAR: readonly (readonly [number, number, number])[] = [
  [-14, 84, 112],
  [84, 66, 150],
  [164, 102, 96],
  [282, 66, 134],
  [362, 84, 88],
  [462, 66, 158],
  [544, 102, 104],
  [660, 84, 138],
  [760, 66, 92],
  [842, 102, 124],
  [960, 66, 162],
  [1042, 84, 100],
  [1142, 102, 140],
  [1260, 66, 106],
  [1340, 84, 130],
  [1442, 66, 156],
  [1524, 102, 98],
  [1642, 84, 142],
  [1742, 66, 110],
  [1824, 110, 132],
]

const EN = 1920
const ZEMIN = 230
const PENCERE = { en: 10, boy: 13, adimX: 18, adimY: 23 }

/** Pencereleri tek çizgide toplar; hangisinin yandığı sabittir, yaklaşık sekizde biri. */
function pencereler() {
  const sonuk: string[] = []
  const yanik: string[] = []
  BINALAR.forEach(([x, en, boy], b) => {
    const sutun = Math.floor((en - 14) / PENCERE.adimX)
    const kenar = (en - (sutun * PENCERE.adimX - (PENCERE.adimX - PENCERE.en))) / 2
    for (let s = 0; s < sutun; s++) {
      for (let k = 0; 14 + k * PENCERE.adimY + PENCERE.boy < boy - 8; k++) {
        const yol = `M${x + kenar + s * PENCERE.adimX} ${ZEMIN - boy + 14 + k * PENCERE.adimY}h${PENCERE.en}v${PENCERE.boy}h-${PENCERE.en}z`
        ;((b * 5 + s * 3 + k * 7) % 8 === 0 ? yanik : sonuk).push(yol)
      }
    }
  })
  return { sonuk: sonuk.join(''), yanik: yanik.join('') }
}

const { sonuk: SONUK, yanik: YANIK } = pencereler()
const GOVDELER = BINALAR.map(([x, en, boy]) => `M${x} ${ZEMIN}v-${boy}h${en}v${boy}z`).join('')

/**
 * Çizim iki kez yan yana dizilir: çok geniş ekranda (21:9, 32:9) şehir büyüyüp yazıların üstüne
 * tırmanmaz, yana doğru uzar.
 */
const DILIMLER = [0, EN]

/** Yerin üstünde duran şehir. Sağdaki kutular da aynı yere oturur; şehir onların arkasına çizilmez. */
export function Sehir() {
  return (
    <>
      <svg
        className="sehir"
        viewBox={`0 0 ${EN * DILIMLER.length} ${ZEMIN}`}
        preserveAspectRatio="xMinYMax slice"
      >
        {DILIMLER.map((x) => (
          <g key={x} transform={`translate(${x} 0)`}>
            <g transform={`translate(0 ${ZEMIN}) scale(1.42 0.62) translate(0 -742)`}>
              <path
                fill="#183f73"
                d="M-10 742V417H43V476H115V375H176V432H252V418H330V415H372V376H410V459H478V463H551V401H601V423H669V432H742V411H805V463H852V473H930V443H1001V407H1039V472H1081V487H1156V393H1213V387H1252V432H1307V400H1383V742Z"
              />
              <path
                fill="#14355f"
                d="M-10 742V477H65V537H128V571H185V444H252V552H327V562H394V475H486V457H542V464H634V529H690V559H751V539H804V556H882V474H977V546H1073V520H1137V515H1226V465H1318V504H1369V471H1428V742Z"
              />
            </g>
            <path fill="#0a203d" d={GOVDELER} />
            <path fill="#1f4577" d={SONUK} />
            <path fill="#ffcf3f" d={YANIK} />
          </g>
        ))}
      </svg>
      <div className="sehir-yer" />
    </>
  )
}
