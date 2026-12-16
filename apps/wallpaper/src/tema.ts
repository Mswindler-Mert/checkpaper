/**
 * Arkaplan temaları. Lively "Customise" menüsündeki açılır liste değeri sıra numarası (0, 1, …) olarak
 * gelir; geliştirmede `?tema=kuzey` gibi kimlikle de seçilebilir. Bilinmeyen değer varsayılana düşer.
 */
export const TEMALAR = [
  { kimlik: 'gece', ad: 'Gece Göğü' },
  { kimlik: 'gunbatimi', ad: 'Gün Batımı' },
  { kimlik: 'kuzey', ad: 'Kuzey Işıkları' },
  { kimlik: 'okyanus', ad: 'Okyanus' },
] as const

export type TemaKimligi = (typeof TEMALAR)[number]['kimlik']

export const VARSAYILAN_TEMA: TemaKimligi = 'gece'

export function temaCoz(deger: unknown): TemaKimligi {
  if (typeof deger === 'number' && Number.isInteger(deger)) {
    return TEMALAR[deger]?.kimlik ?? VARSAYILAN_TEMA
  }
  if (typeof deger === 'string') {
    const metin = deger.trim()
    const bulunan = TEMALAR.find((t) => t.kimlik === metin)
    if (bulunan) return bulunan.kimlik
    if (/^\d+$/.test(metin)) return temaCoz(Number(metin))
  }
  return VARSAYILAN_TEMA
}
