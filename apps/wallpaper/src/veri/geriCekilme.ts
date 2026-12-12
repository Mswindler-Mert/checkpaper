export const YOKLAMA_ARALIGI_MS = 5 * 60_000

/** Üst üste hata sayısına göre bekleme: 1 → 2 → 5 → 15 → 30 dk (sonra 30 dk'da sabit). */
const GERI_CEKILME_DAKIKA = [1, 2, 5, 15, 30] as const

export function sonrakiBeklemeMs(ardisikHata: number): number {
  if (ardisikHata <= 0) return YOKLAMA_ARALIGI_MS
  const indeks = Math.min(ardisikHata, GERI_CEKILME_DAKIKA.length) - 1
  return (GERI_CEKILME_DAKIKA[indeks] ?? 30) * 60_000
}
