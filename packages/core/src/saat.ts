import { gecerliGunMu, gunBaslangiciDakika } from './gun.ts'
import type { Ayarlar } from './tipler.ts'

const STANDART_SAAT_DESENI = /^([01]\d|2[0-3]):([0-5]\d)$/
const GUN_DAKIKASI = 24 * 60
const OGLEN_DAKIKASI = 12 * 60

/**
 * Standart "HH:MM" (`00:00` - `23:59`) saat metnini gece yarısından itibaren dakikaya çevirir.
 * `24:00` kabul edilmez; bitiş saatleri için `bitisSaatiDakika` kullanılır.
 */
export function saatDakika(saat: string): number {
  const eslesme = STANDART_SAAT_DESENI.exec(saat)
  if (!eslesme) {
    throw new RangeError(`Saat "HH:MM" (00:00-23:59) biçiminde olmalı: "${saat}"`)
  }
  return Number(eslesme[1]) * 60 + Number(eslesme[2])
}

/**
 * Bitiş saati için "HH:MM" (`00:00` - `24:00`) ayrıştırır.
 * `24:00` değeri `1440` dakika olarak döner (`ayarlar.uyanik_bitis` varsayılanı).
 */
export function bitisSaatiDakika(saat: string): number {
  if (saat === '24:00') return GUN_DAKIKASI
  return saatDakika(saat)
}

/**
 * Bir duvar saati dakikasını (`0..1440`) mantıksal gün başlangıcına (`gunBaslangiciDk`) göre
 * `[0, 1440]` aralığındaki göreli dakikaya çevirir.
 *
 * Örneğin `gunBaslangici = 04:00` (240) iken:
 * - `08:00` (480) -> `240`
 * - `23:00` (1380) -> `1140`
 * - `24:00` (1440) veya `00:00` (0) -> `1200`
 * - `01:00` (60) -> `1260`
 */
export function mantiksalGunDakikasi(
  saatDk: number,
  gunBaslangiciDk: number,
  bitisMi: boolean = false,
): number {
  const normalize = saatDk === GUN_DAKIKASI ? 0 : saatDk
  const fark = normalize - gunBaslangiciDk
  if (fark < 0) return fark + GUN_DAKIKASI
  if (fark === 0 && bitisMi) return GUN_DAKIKASI
  return fark
}

/**
 * Kullanıcı ayarlarını K15 ve veritabanı kısıtlarıyla uyumlu biçimde doğrular.
 * Geçerliyse `null`, geçersizse Türkçe hata mesajı döndürür.
 */
export function ayarlariDogrula(ayarlar: Ayarlar): string | null {
  try {
    gunBaslangiciDakika(ayarlar.gunBaslangici)
  } catch {
    return "Gün başlangıcı 00:00 ile 11:59 arasında 'SS:DD' biçiminde olmalıdır."
  }

  let uyanikBasDk: number
  try {
    uyanikBasDk = saatDakika(ayarlar.uyanikBaslangic)
  } catch {
    return "Uyanık başlangıç saati 00:00 ile 23:59 arasında 'SS:DD' biçiminde olmalıdır."
  }

  let uyanikBitDk: number
  try {
    uyanikBitDk = bitisSaatiDakika(ayarlar.uyanikBitis)
  } catch {
    return "Uyanık bitiş saati 00:00 ile 24:00 arasında 'SS:DD' biçiminde olmalıdır."
  }

  if (ayarlar.uyanikBaslangic === ayarlar.uyanikBitis || uyanikBasDk === uyanikBitDk) {
    return 'Uyanık başlangıç ve bitiş saatleri aynı olamaz.'
  }

  let geceDk: number
  try {
    geceDk = saatDakika(ayarlar.geceBaslangici)
  } catch {
    return "Gece başlangıcı 12:00 ile 23:59 arasında 'SS:DD' biçiminde olmalıdır."
  }
  if (geceDk < OGLEN_DAKIKASI) {
    return 'Gece başlangıcı en erken 12:00 olmalıdır.'
  }

  const tasma = ayarlar.geceTasmasiBaslangic
  if (tasma !== null && tasma !== undefined && !gecerliGunMu(tasma)) {
    return 'Gece taşması başlangıcı geçerli bir tarih olmalıdır.'
  }

  try {
    Intl.DateTimeFormat('en-US', { timeZone: ayarlar.saatDilimi })
  } catch {
    return `Geçersiz saat dilimi: ${ayarlar.saatDilimi}`
  }

  return null
}
