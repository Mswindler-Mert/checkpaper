/**
 * Arkaplan temaları. Lively "Customise" menüsündeki açılır liste değeri sıra numarası (0, 1, …) olarak
 * gelir; geliştirmede `?tema=kuzey` gibi kimlikle de seçilebilir. Bilinmeyen değer varsayılana düşer.
 */
export const TEMALAR = [
  { kimlik: 'gece', ad: 'Gece Göğü' },
  { kimlik: 'gunbatimi', ad: 'Gün Batımı' },
  { kimlik: 'kuzey', ad: 'Kuzey Işıkları' },
  { kimlik: 'okyanus', ad: 'Okyanus' },
  // Sıra Lively'de kayıtlı değerdir: yeni tema hep sona eklenir.
  { kimlik: 'sehir', ad: 'Gece Şehri' },
] as const

export type TemaKimligi = (typeof TEMALAR)[number]['kimlik']

export const VARSAYILAN_TEMA: TemaKimligi = 'sehir'

/** Hedeflere ve derslere sırayla verilen renkler (halka, ray ve kutu parıltısı aynı rengi kullanır). */
const CANLI_PALET = [
  '#fbbf24',
  '#818cf8',
  '#f472b6',
  '#34d399',
  '#22d3ee',
  '#a78bfa',
  '#fb7185',
  '#a3e635',
  '#fdba74',
] as const

/** Gece şehrinde mercan yalnız uyarıdır, hedef rengi olmaz; telefondaki sırayla aynı. */
const SEHIR_PALETI = [
  '#ffcf3f',
  '#6cc3b5',
  '#7fb0ea',
  '#f5bd58',
  '#7fd6c8',
  '#a9cdfb',
  '#ffe08a',
  '#d3e6ff',
  '#d99a1e',
] as const

export function temaPaleti(tema: TemaKimligi): readonly string[] {
  return tema === 'sehir' ? SEHIR_PALETI : CANLI_PALET
}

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
