/** Instagram story boyutu (9:16). */
export const KART_GENISLIK = 1080
export const KART_YUKSEKLIK = 1920

/**
 * Bu çizginin altı `checkpaper` filigranına ayrılmıştır: hiçbir hedef satırı, ilerleme çubuğu ya da not
 * buraya taşamaz. Filigran metni bölgenin içinde, sabit konumda çizilir.
 */
export const ALT_BOLGE_Y = 1770
export const FILIGRAN_Y = 1850

/** Kartta gösterilebilecek en çok satır (özet satırı dahil). Fazlası `+N hedef` satırına toplanır. */
export const EN_COK_SATIR = 7

/** Bu sayıdan fazla satır varsa üst bölümler sıkılaştırılır. */
const RAHAT_SATIR = 5

export interface OzetYerlesimi {
  kompakt: boolean
  seritY: number
  sayacY: number
  sayacEtiketY: number
  kutuY: number
  kutuYukseklik: number
  hedeflerBaslikY: number
  satirBaslangicY: number
  satirYuksekligi: number
  baslikPunto: number
  degerPunto: number
  cubukYuksekligi: number
  /** Başlık taban çizgisinden çubuğun üstüne uzaklık. */
  cubukOfset: number
}

/**
 * Hedef satırı sayısına göre dikey yerleşim. `satirYuvasi`: gösterilen hedef satırları + (varsa) `+N hedef` satırı.
 * Satırlar `ALT_BOLGE_Y` üstündeki alana eşit bölünür; çok satır varsa üst bölümler sıkılaşır.
 */
export function ozetYerlesimi(satirYuvasi: number): OzetYerlesimi {
  const yuva = Math.max(1, satirYuvasi)
  const kompakt = yuva > RAHAT_SATIR
  const ust = kompakt
    ? {
        seritY: 440,
        sayacY: 720,
        sayacEtiketY: 775,
        kutuY: 825,
        kutuYukseklik: 180,
        hedeflerBaslikY: 1065,
      }
    : {
        seritY: 470,
        sayacY: 780,
        sayacEtiketY: 835,
        kutuY: 920,
        kutuYukseklik: 190,
        hedeflerBaslikY: 1210,
      }
  const satirBaslangicY = ust.hedeflerBaslikY + 40
  const alan = ALT_BOLGE_Y - 10 - satirBaslangicY
  const satirYuksekligi = Math.min(130, Math.floor(alan / yuva))
  const baslikPunto = Math.min(44, Math.round(satirYuksekligi * 0.38))
  return {
    kompakt,
    ...ust,
    satirBaslangicY,
    satirYuksekligi,
    baslikPunto,
    degerPunto: Math.min(36, Math.round(satirYuksekligi * 0.31)),
    cubukYuksekligi: Math.min(20, Math.round(satirYuksekligi * 0.16)),
    cubukOfset: Math.round(baslikPunto * 0.5),
  }
}

/** Son satırın (çubuk dahil) alt kenarı; her zaman `ALT_BOLGE_Y` üstünde kalmalıdır. */
export function sonSatirAltKenari(y: OzetYerlesimi, satirYuvasi: number): number {
  const sonBaslangic = y.satirBaslangicY + (Math.max(1, satirYuvasi) - 1) * y.satirYuksekligi
  return sonBaslangic + y.baslikPunto + y.cubukOfset + y.cubukYuksekligi
}
