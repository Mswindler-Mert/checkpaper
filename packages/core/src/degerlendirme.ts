import type { HedefSurumu, Sonuc, Yon } from './tipler.ts'

/**
 * Tam ve bronz eşiklerin hedef yönüyle tutarlı olup olmadığını kontrol eder.
 * Geçerliyse `null`, geçersizse Türkçe hata mesajı döndürür.
 */
export function esikleriDogrula(
  yon: Yon,
  tamEsik: number,
  bronzEsik: number | null,
): string | null {
  if (!Number.isFinite(tamEsik) || tamEsik < 0) {
    return 'Tam eşik sıfır veya pozitif bir sayı olmalıdır.'
  }
  if (bronzEsik !== null && (!Number.isFinite(bronzEsik) || bronzEsik < 0)) {
    return 'Bronz eşik sıfır veya pozitif bir sayı olmalıdır.'
  }
  if (yon === 'en_az' && bronzEsik !== null && bronzEsik > tamEsik) {
    return 'En az hedeflerde bronz eşik, tam eşikten büyük olamaz.'
  }
  if (yon === 'en_cok' && bronzEsik !== null && bronzEsik < tamEsik) {
    return 'En çok hedeflerde bronz eşik, tam eşikten küçük olamaz.'
  }
  return null
}

/**
 * Bir değeri hedefin yönü ve sürüm eşiklerine göre değerlendirir.
 * K3 gereği veri yoksa (`deger === undefined`) her iki yönde de sonuç `'yok'` döner.
 */
export function esikDegerlendir(
  yon: Yon,
  surum: Pick<HedefSurumu, 'tamEsik' | 'bronzEsik'>,
  deger: number | undefined,
): Sonuc {
  if (deger === undefined) return 'yok'

  if (yon === 'en_az') {
    if (deger >= surum.tamEsik) return 'tam'
    if (surum.bronzEsik !== null && deger >= surum.bronzEsik) return 'bronz'
    return 'yok'
  }

  if (deger <= surum.tamEsik) return 'tam'
  if (surum.bronzEsik !== null && deger <= surum.bronzEsik) return 'bronz'
  return 'yok'
}
