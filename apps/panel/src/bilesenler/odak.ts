import type { CihazSatiri } from '../db/donustur.ts'

const HEATMAP_ADRESI = 'http://127.0.0.1:8765/'
/** Heatmap'in kabul ettiği en uzun odak süresi. */
const EN_COK_DK = 960

/**
 * Heatmap'in odak kutusunu dolu açan adres; odak kendiliğinden başlamaz. Ad `#` sonrasında durduğu için
 * sunucuya ve günlüğe gitmez. Ad boşsa `null`.
 */
export function odakAdresi(ad: string, dakika: number | null): string | null {
  const temiz = ad.trim()
  if (temiz === '') return null
  const sure =
    dakika !== null && dakika > 0
      ? `&dk=${Math.min(EN_COK_DK, Math.max(1, Math.round(dakika)))}`
      : ''
  return `${HEATMAP_ADRESI}#odak=${encodeURIComponent(temiz)}${sure}`
}

/** Heatmap kullanmayan hesapta düğme boş bir adrese giderdi; yalnız bağlı Heatmap varsa gösterilir. */
export function heatmapBagliMi(
  cihazlar: readonly Pick<CihazSatiri, 'tur' | 'iptal_edildi'>[],
): boolean {
  return cihazlar.some((c) => c.tur === 'heatmap' && c.iptal_edildi === null)
}
