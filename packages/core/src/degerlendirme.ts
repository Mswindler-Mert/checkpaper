import { DAKIKA_MS } from './oturum.ts'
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

/**
 * Dakika birimli hedefleri kayan nokta hatası olmadan tam sayı milisaniye (`toplamMs`) eşiğiyle değerlendirir (K5).
 */
export function esikDegerlendirMs(
  yon: Yon,
  surum: Pick<HedefSurumu, 'tamEsik' | 'bronzEsik'>,
  sureMs: number | undefined,
): Sonuc {
  if (sureMs === undefined) return 'yok'
  const tamMs = Math.round(surum.tamEsik * DAKIKA_MS)
  const bronzMs = surum.bronzEsik === null ? null : Math.round(surum.bronzEsik * DAKIKA_MS)
  const ms = Math.round(sureMs)

  if (yon === 'en_az') {
    if (ms >= tamMs) return 'tam'
    if (bronzMs !== null && ms >= bronzMs) return 'bronz'
    return 'yok'
  }

  if (ms <= tamMs) return 'tam'
  if (bronzMs !== null && ms <= bronzMs) return 'bronz'
  return 'yok'
}

export interface KartBicimGirdisi {
  deger: number | undefined
  sureMs?: number | undefined
  birim: string
  yon: Yon
  tamEsik: number
  bronzEsik: number | null
}

/**
 * Kart üzerindeki ilerleme sayısını hedefin değerlendirme sonucuyla çelişmeyecek şekilde yöne duyarlı biçimlendirir (K5):
 * - Veri yoksa `'—'`
 * - Dakika dışındaki metriklerde Türkçe sayı biçimi (`7.340`)
 * - Dakika metriklerinde: `0 ms -> '0'`, `(0, 1 dk) -> '<1'`, `>= 1 dk` iken `en_az` için aşağı (`floor`),
 *   `en_cok` için yukarı (`ceil`) tam dakikaya yuvarlar (ör. `en_az 60` hedefte `59.7 dk -> '59'`; `en_cok 60` hedefte `60.2 dk -> '61'`).
 *   Kesirli eşik kullanılmışsa aynı yöne duyarlı kural 1 ondalık basamakla uygulanır.
 */
export function kartDegeriBicimlendir(girdi: KartBicimGirdisi): string {
  if (girdi.deger === undefined) return '—'
  if (girdi.birim !== 'dk') {
    return girdi.deger.toLocaleString('tr-TR')
  }

  const ms = Math.round(girdi.sureMs ?? girdi.deger * DAKIKA_MS)
  if (ms <= 0) return '0'

  const tamSayiEsik =
    Number.isInteger(girdi.tamEsik) &&
    (girdi.bronzEsik === null || Number.isInteger(girdi.bronzEsik))

  if (tamSayiEsik) {
    if (ms < DAKIKA_MS) return '<1'
    const tamDk = girdi.yon === 'en_az' ? Math.floor(ms / DAKIKA_MS) : Math.ceil(ms / DAKIKA_MS)
    return tamDk.toLocaleString('tr-TR')
  }

  // Kesirli eşik (ör. 0,5 dk veya 1,5 dk): 0,1 dk hassasiyetinde yöne duyarlı biçimlendirme
  const ondaBirMs = DAKIKA_MS / 10
  if (girdi.yon === 'en_az') {
    if (ms < ondaBirMs) return '<0,1'
    const deger = Math.floor(ms / ondaBirMs) / 10
    return deger.toLocaleString('tr-TR', { maximumFractionDigits: 1 })
  }
  const deger = Math.ceil(ms / ondaBirMs) / 10
  return deger.toLocaleString('tr-TR', { maximumFractionDigits: 1 })
}
