/**
 * "Gün" kavramının tek kaynağı. Tarih hesabı başka yerde elle yapılmaz (bkz. CLAUDE.md §10).
 *
 * Gün sınırı (`gunBaslangici`, ör. "04:00") gece yarısından sonraki saatleri önceki güne yazar:
 * 03:59'daki oturum dünün, 04:00'teki oturum bugünün sayılır. Hesap duvar saatiyle yapılır
 * (yerel saat ve tarih okunur, takvim günü üzerinden bir gün geri gidilir), böylece yaz saati
 * uygulayan bir saat diliminde de doğru kalır.
 *
 * Bağımlılık yoktur; tarayıcıda, Node'da ve Deno'da (Edge Functions) aynı şekilde çalışır.
 */

import type { Ayarlar, IsoHaftaGunu } from './tipler.ts'

export const VARSAYILAN_SAAT_DILIMI = 'Europe/Istanbul'
export const VARSAYILAN_GUN_BASLANGICI = '04:00'

/** Doğrulanmış `YYYY-MM-DD` mantıksal gün anahtarı. */
export type GunAnahtari = string & { readonly __gun: unique symbol }

/** Veritabanıyla aynı sınır: gün başlangıcı 00:00 ile 11:59 arasında olmalı. */
const EN_GEC_GUN_BASLANGICI_DK = 12 * 60
const GUN_MS = 86_400_000

const SAAT_DAKIKA = /^([01]\d|2[0-3]):([0-5]\d)$/
const GUN_DESENI = /^(\d{4})-(\d{2})-(\d{2})$/

/** "HH:MM" biçimindeki gün başlangıcını gece yarısından itibaren dakikaya çevirir. */
export function gunBaslangiciDakika(gunBaslangici: string): number {
  const eslesme = SAAT_DAKIKA.exec(gunBaslangici)
  if (!eslesme) {
    throw new RangeError(`Gün başlangıcı "HH:MM" biçiminde olmalı: "${gunBaslangici}"`)
  }
  const dakika = Number(eslesme[1]) * 60 + Number(eslesme[2])
  if (dakika >= EN_GEC_GUN_BASLANGICI_DK) {
    throw new RangeError(`Gün başlangıcı 12:00'den önce olmalı: "${gunBaslangici}"`)
  }
  return dakika
}

interface YerelParcalar {
  yil: number
  ay: number
  gun: number
  dakika: number
}

/** Önbellekte tutulan en fazla biçimleyici sayısı; dolunca en uzun süredir kullanılmayan çıkar. */
export const BICIMLEYICI_ONBELLEK_SINIRI = 16

const bicimleyiciler = new Map<string, Intl.DateTimeFormat>()

/** Yalnızca testler için: önbellekteki biçimleyici sayısı. */
export function bicimleyiciOnbellekBoyutu(): number {
  return bicimleyiciler.size
}

function bicimleyici(saatDilimi: string): Intl.DateTimeFormat {
  let b = bicimleyiciler.get(saatDilimi)
  if (b) {
    // Map ekleme sırasını korur: sona taşımak "en son kullanılan" demek.
    bicimleyiciler.delete(saatDilimi)
  } else {
    b = new Intl.DateTimeFormat('en-US', {
      timeZone: saatDilimi,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hourCycle: 'h23',
    })
    if (bicimleyiciler.size >= BICIMLEYICI_ONBELLEK_SINIRI) {
      const enEski = bicimleyiciler.keys().next()
      if (!enEski.done) bicimleyiciler.delete(enEski.value)
    }
  }
  bicimleyiciler.set(saatDilimi, b)
  return b
}

function yerelParcalar(zaman: Date, saatDilimi: string): YerelParcalar {
  const sayilar: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {}
  for (const parca of bicimleyici(saatDilimi).formatToParts(zaman)) {
    if (parca.type !== 'literal') sayilar[parca.type] = Number(parca.value)
  }
  const { year, month, day, hour, minute } = sayilar
  if (
    year === undefined ||
    month === undefined ||
    day === undefined ||
    hour === undefined ||
    minute === undefined
  ) {
    throw new Error(`Yerel saat okunamadı (saat dilimi: ${saatDilimi})`)
  }
  return { yil: year, ay: month, gun: day, dakika: hour * 60 + minute }
}

/** Bir anın saat dilimindeki duvar saati dakikasını (`0..1439`) döndürür. */
export function yerelDakika(zaman: Date, saatDilimi: string = VARSAYILAN_SAAT_DILIMI): number {
  if (Number.isNaN(zaman.getTime())) {
    throw new RangeError('Geçersiz zaman')
  }
  return yerelParcalar(zaman, saatDilimi).dakika
}

function ikiHane(sayi: number): string {
  return String(sayi).padStart(2, '0')
}

function dortHane(sayi: number): string {
  return String(sayi).padStart(4, '0')
}

function utcTarihtenGun(takvim: Date): GunAnahtari {
  return `${dortHane(takvim.getUTCFullYear())}-${ikiHane(takvim.getUTCMonth() + 1)}-${ikiHane(takvim.getUTCDate())}` as GunAnahtari
}

function gunParcalari(gun: string): { yil: number; ay: number; gun: number } | null {
  const eslesme = GUN_DESENI.exec(gun)
  if (!eslesme) return null
  const yil = Number(eslesme[1])
  const ay = Number(eslesme[2])
  const takvimGunu = Number(eslesme[3])
  if (ay < 1 || ay > 12 || takvimGunu < 1 || takvimGunu > 31) return null

  const takvim = new Date(Date.UTC(yil, ay - 1, takvimGunu))
  if (
    takvim.getUTCFullYear() !== yil ||
    takvim.getUTCMonth() + 1 !== ay ||
    takvim.getUTCDate() !== takvimGunu
  ) {
    return null
  }
  return { yil, ay, gun: takvimGunu }
}

function gunUtcMs(gun: GunAnahtari): number {
  const parcalar = gunParcalari(gun)
  if (!parcalar) {
    throw new RangeError(`Geçersiz gün anahtarı: "${gun}"`)
  }
  return Date.UTC(parcalar.yil, parcalar.ay - 1, parcalar.gun)
}

/** Verilen metnin gerçek bir `YYYY-MM-DD` takvim günü olup olmadığını doğrular. */
export function gecerliGunMu(deger: string): deger is GunAnahtari {
  return gunParcalari(deger) !== null
}

/** Metni doğrular ve markalı `GunAnahtari` olarak döndürür; geçersizse `RangeError` fırlatır. */
export function gunAnahtariYap(deger: string): GunAnahtari {
  if (!gecerliGunMu(deger)) {
    throw new RangeError(`Geçersiz gün anahtarı: "${deger}"`)
  }
  return deger
}

/**
 * Bir anın hangi güne ait olduğunu `YYYY-MM-DD` olarak döndürür.
 *
 * @param zaman          Ölçülen an (ör. oturumun başlangıcı).
 * @param gunBaslangici  "HH:MM", 00:00 ile 11:59 arası (ayarlardaki `gun_baslangici`).
 * @param saatDilimi     IANA saat dilimi; varsayılan Europe/Istanbul.
 */
export function gunAnahtari(
  zaman: Date,
  gunBaslangici: string,
  saatDilimi: string = VARSAYILAN_SAAT_DILIMI,
): GunAnahtari {
  if (Number.isNaN(zaman.getTime())) {
    throw new RangeError('Geçersiz zaman')
  }
  const sinirDk = gunBaslangiciDakika(gunBaslangici)
  const { yil, ay, gun, dakika } = yerelParcalar(zaman, saatDilimi)

  // Takvim günü UTC üzerinden ilerletilir: saat dilimi ve yaz saati burada artık rol oynamaz.
  const takvim = new Date(Date.UTC(yil, ay - 1, gun))
  if (dakika < sinirDk) {
    takvim.setUTCDate(takvim.getUTCDate() - 1)
  }
  return utcTarihtenGun(takvim)
}

/** Bir gün anahtarına tam sayı gün ekler (negatif değer geri gider). */
export function gunEkle(gun: GunAnahtari, eklenecekGun: number): GunAnahtari {
  if (!Number.isInteger(eklenecekGun)) {
    throw new RangeError(`Eklenecek gün tam sayı olmalı: ${eklenecekGun}`)
  }
  const takvim = new Date(gunUtcMs(gun))
  takvim.setUTCDate(takvim.getUTCDate() + eklenecekGun)
  return utcTarihtenGun(takvim)
}

/** İki gün arasındaki tam gün farkını (`bitis - baslangic`) döndürür. */
export function gunFarki(baslangic: GunAnahtari, bitis: GunAnahtari): number {
  return Math.round((gunUtcMs(bitis) - gunUtcMs(baslangic)) / GUN_MS)
}

/** `baslangic`'tan `bitis`'e kadar (ikisi de dahil) günleri sırayla üretir. */
export function* gunAraligi(
  baslangic: GunAnahtari,
  bitis: GunAnahtari,
): Generator<GunAnahtari, void, undefined> {
  const basMs = gunUtcMs(baslangic)
  const bitMs = gunUtcMs(bitis)
  for (let ms = basMs; ms <= bitMs; ms += GUN_MS) {
    yield utcTarihtenGun(new Date(ms))
  }
}

/** Gün anahtarının ISO-8601 hafta gününü döndürür (1 = Pazartesi ... 7 = Pazar). */
export function isoHaftaGunu(gun: GunAnahtari): IsoHaftaGunu {
  const utcGun = new Date(gunUtcMs(gun)).getUTCDay()
  return (utcGun === 0 ? 7 : utcGun) as IsoHaftaGunu
}

/** Günün içinde bulunduğu ISO haftasının pazartesi gününü döndürür. */
export function haftaBaslangici(gun: GunAnahtari): GunAnahtari {
  return gunEkle(gun, -(isoHaftaGunu(gun) - 1))
}

/** Günün içinde bulunduğu ISO haftasının pazar gününü döndürür. */
export function haftaSonu(gun: GunAnahtari): GunAnahtari {
  return gunEkle(haftaBaslangici(gun), 6)
}

/** Haftayı tekil olarak temsil eden anahtar (pazartesinin `GunAnahtari`). */
export function haftaAnahtari(gun: GunAnahtari): GunAnahtari {
  return haftaBaslangici(gun)
}

/** Kullanıcı ayarlarına göre şu anki mantıksal günü döndürür. */
export function bugun(
  simdi: Date,
  ayarlar: Pick<Ayarlar, 'gunBaslangici' | 'saatDilimi'>,
): GunAnahtari {
  return gunAnahtari(simdi, ayarlar.gunBaslangici, ayarlar.saatDilimi)
}

/**
 * Verilen takvim günündeki bir duvar saatinin (`0 <= dakika < 1440`) saat dilimine göre
 * tam epoch milisaniyesini hesaplar. Yaz saati ileri/geri geçişlerinde duvar saati sınırını korur.
 */
export function duvarSaatiMs(gun: GunAnahtari, dakika: number, saatDilimi: string): number {
  const parcalar = gunParcalari(gun)
  if (!parcalar) {
    throw new RangeError(`Geçersiz gün anahtarı: "${gun}"`)
  }
  if (!Number.isInteger(dakika) || dakika < 0 || dakika >= 24 * 60) {
    throw new RangeError(`Dakika 0..1439 aralığında tam sayı olmalı: ${dakika}`)
  }

  const hedefUtcGibi = Date.UTC(
    parcalar.yil,
    parcalar.ay - 1,
    parcalar.gun,
    Math.floor(dakika / 60),
    dakika % 60,
    0,
    0,
  )

  const p1 = yerelParcalar(new Date(hedefUtcGibi), saatDilimi)
  const sapma1 = Date.UTC(p1.yil, p1.ay - 1, p1.gun, 0, p1.dakika, 0, 0) - hedefUtcGibi
  const aday1 = hedefUtcGibi - sapma1

  const p2 = yerelParcalar(new Date(aday1), saatDilimi)
  const sapma2 = Date.UTC(p2.yil, p2.ay - 1, p2.gun, 0, p2.dakika, 0, 0) - aday1
  const aday2 = hedefUtcGibi - sapma2

  // Standart gün ve ileri atlamada aday2 tam sınırı verir; geri atlamada kronolojik ilk geçişi seç.
  if (aday1 !== aday2) {
    const erken = Math.min(aday1, aday2)
    const pErken = yerelParcalar(new Date(erken), saatDilimi)
    if (
      pErken.yil === parcalar.yil &&
      pErken.ay === parcalar.ay &&
      pErken.gun === parcalar.gun &&
      pErken.dakika === dakika
    ) {
      return erken
    }
  }
  return aday2
}

const GECE_SAAT_DESENI = /^([01]\d|2[0-3]):([0-5]\d)$/

function geceBaslangiciDakika(geceBaslangici: string): number {
  const eslesme = GECE_SAAT_DESENI.exec(geceBaslangici)
  if (!eslesme) {
    throw new RangeError(`Gece başlangıcı "HH:MM" biçiminde olmalı: "${geceBaslangici}"`)
  }
  const dakika = Number(eslesme[1]) * 60 + Number(eslesme[2])
  if (dakika < EN_GEC_GUN_BASLANGICI_DK) {
    throw new RangeError(`Gece başlangıcı en erken 12:00 olmalı: "${geceBaslangici}"`)
  }
  return dakika
}

/**
 * Bir mantıksal günün `[baslangicMs, bitisMs)` tam zaman penceresini döndürür.
 * Örneğin `2026-12-13` ve `gunBaslangici = "04:00"` için `[2026-12-13 04:00, 2026-12-14 04:00)`.
 */
export function gunPenceresiMs(
  gun: GunAnahtari,
  ayarlar: Pick<Ayarlar, 'gunBaslangici' | 'saatDilimi'>,
): { baslangicMs: number; bitisMs: number } {
  const sinirDk = gunBaslangiciDakika(ayarlar.gunBaslangici)
  const baslangicMs = duvarSaatiMs(gun, sinirDk, ayarlar.saatDilimi)
  const bitisMs = duvarSaatiMs(gunEkle(gun, 1), sinirDk, ayarlar.saatDilimi)
  return { baslangicMs, bitisMs }
}

/**
 * Bir mantıksal günün gece kuralı penceresini (`[geceBaslangici, ertesi gunBaslangici)`) döndürür.
 * Örneğin `2026-12-13`, `geceBaslangici = "23:00"`, `gunBaslangici = "04:00"` için
 * `[2026-12-13 23:00, 2026-12-14 04:00)`.
 */
export function gecePenceresiMs(
  gun: GunAnahtari,
  ayarlar: Pick<Ayarlar, 'gunBaslangici' | 'geceBaslangici' | 'saatDilimi'>,
): { baslangicMs: number; bitisMs: number } {
  const sinirDk = gunBaslangiciDakika(ayarlar.gunBaslangici)
  const geceDk = geceBaslangiciDakika(ayarlar.geceBaslangici)
  const baslangicMs = duvarSaatiMs(gun, geceDk, ayarlar.saatDilimi)
  const bitisMs = duvarSaatiMs(gunEkle(gun, 1), sinirDk, ayarlar.saatDilimi)
  return { baslangicMs, bitisMs }
}

/**
 * Şu andan sonraki ilk gün sınırı geçişinin tam `Date` anını döndürür.
 * Arayüzler gün dönümünde zamanlayıcı kurmak için kullanır.
 */
export function sonrakiGunSiniri(
  simdi: Date,
  ayarlar: Pick<Ayarlar, 'gunBaslangici' | 'saatDilimi'>,
): Date {
  const mevcutGun = gunAnahtari(simdi, ayarlar.gunBaslangici, ayarlar.saatDilimi)
  const sinirDk = gunBaslangiciDakika(ayarlar.gunBaslangici)
  const hedefTakvim = gunEkle(mevcutGun, 1)
  const aday2 = duvarSaatiMs(hedefTakvim, sinirDk, ayarlar.saatDilimi)

  // Yaz saati geçişlerinde (ileri/geri) olası adayları kronolojik sırayla sına.
  const adaylar = [aday2 - 3_600_000, aday2, aday2 + 3_600_000].sort((a, b) => a - b)
  for (const ms of adaylar) {
    if (ms > simdi.getTime()) {
      const adayTarih = new Date(ms)
      if (gunAnahtari(adayTarih, ayarlar.gunBaslangici, ayarlar.saatDilimi) !== mevcutGun) {
        return adayTarih
      }
    }
  }
  return new Date(aday2)
}
