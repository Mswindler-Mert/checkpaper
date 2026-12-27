/**
 * Görevler (tek seferlik işler): hedeflerden ayrıdır; zincir, halka ve kalkana etkisi yoktur.
 *
 * Bütün tarih hesapları `gun.ts` ve `saat.ts` yardımcılarından geçer; tüm fonksiyonlar saftır ve
 * girdilerini değiştirmez.
 */

import {
  duvarSaatiMs,
  gecerliGunMu,
  gunAnahtari,
  gunPenceresiMs,
  haftaBaslangici,
  haftaSonu,
  isoHaftaGunu,
  yerelDakika,
  type GunAnahtari,
} from './gun.ts'
import { saatDakika } from './saat.ts'
import type { Ayarlar } from './tipler.ts'

export type GorevZorlugu = 'kolay' | 'orta' | 'zor'

export interface Gorev {
  id: string
  baslik: string
  isAdi: string
  gun: GunAnahtari | null
  hafta: GunAnahtari | null
  sonTarihMs: number | null
  tahminiDk: number | null
  zorluk: GorevZorlugu | null
  yapildiMs: number | null
  olusturulduMs: number
}

export type GorevGirdisi = Pick<
  Gorev,
  'baslik' | 'isAdi' | 'gun' | 'hafta' | 'sonTarihMs' | 'tahminiDk' | 'zorluk'
>

export type GorevBolumu = 'geciken' | 'bugun' | 'hafta' | 'sonra' | 'biten'
export type GecikmeNedeni = 'son_tarih' | 'gun' | 'hafta'
export type GorevAyarlari = Pick<Ayarlar, 'gunBaslangici' | 'saatDilimi'>

export interface IsIlerlemesi {
  biten: number
  toplam: number
}

const BASLIK_EN_COK = 120
const IS_ADI_EN_COK = 60
const TAHMINI_EN_AZ_DK = 1
const TAHMINI_EN_COK_DK = 6000

/** Görev girdisini doğrular; geçerliyse `null`, değilse Türkçe hata cümlesi döndürür. */
export function gorevDogrula(girdi: GorevGirdisi): string | null {
  const baslik = girdi.baslik.trim()
  if (baslik.length === 0) {
    return 'Görev başlığı boş olamaz.'
  }
  if (baslik.length > BASLIK_EN_COK) {
    return `Görev başlığı en çok ${BASLIK_EN_COK} karakter olabilir.`
  }

  const isAdi = girdi.isAdi.trim()
  if (isAdi.length > IS_ADI_EN_COK) {
    return `İş adı en çok ${IS_ADI_EN_COK} karakter olabilir.`
  }

  if (girdi.gun !== null && girdi.hafta !== null) {
    return 'Görev aynı anda hem güne hem haftaya planlanamaz.'
  }
  if (girdi.gun !== null && !gecerliGunMu(girdi.gun)) {
    return 'Planlanan gün geçerli bir tarih olmalıdır.'
  }
  if (girdi.hafta !== null) {
    if (!gecerliGunMu(girdi.hafta)) {
      return 'Planlanan hafta geçerli bir tarih olmalıdır.'
    }
    if (isoHaftaGunu(girdi.hafta) !== 1) {
      return 'Planlanan hafta pazartesi günü olmalıdır.'
    }
  }

  if (girdi.sonTarihMs !== null && !Number.isFinite(girdi.sonTarihMs)) {
    return 'Son tarih geçerli bir zaman olmalıdır.'
  }

  if (girdi.tahminiDk !== null) {
    if (
      !Number.isInteger(girdi.tahminiDk) ||
      girdi.tahminiDk < TAHMINI_EN_AZ_DK ||
      girdi.tahminiDk > TAHMINI_EN_COK_DK
    ) {
      return 'Tahmini süre 1 ile 6000 dakika arasında tam sayı olmalıdır.'
    }
  }

  if (
    girdi.zorluk !== null &&
    girdi.zorluk !== 'kolay' &&
    girdi.zorluk !== 'orta' &&
    girdi.zorluk !== 'zor'
  ) {
    return 'Zorluk yalnızca kolay, orta veya zor olabilir.'
  }

  return null
}

function planGecikmeNedeni(
  gorev: Gorev,
  bugun: GunAnahtari,
  simdiMs: number,
): GecikmeNedeni | null {
  if (gorev.sonTarihMs !== null && simdiMs >= gorev.sonTarihMs) return 'son_tarih'
  if (gorev.gun !== null && gorev.gun < bugun) return 'gun'
  if (gorev.hafta !== null && gorev.hafta < haftaBaslangici(bugun)) return 'hafta'
  return null
}

/** Bitmemiş bir görevin gecikme nedenini döndürür; bitmiş veya gecikmemişse `null`. */
export function gecikmeNedeni(gorev: Gorev, bugun: GunAnahtari, simdi: Date): GecikmeNedeni | null {
  const simdiMs = simdi.getTime()
  if (Number.isNaN(simdiMs)) {
    throw new RangeError('Geçersiz zaman')
  }
  if (gorev.yapildiMs !== null) return null
  return planGecikmeNedeni(gorev, bugun, simdiMs)
}

function planBolumu(
  gorev: Gorev,
  bugun: GunAnahtari,
  buHaftaBas: GunAnahtari,
  buHaftaSon: GunAnahtari,
  sonTarihGunu: GunAnahtari | null,
): 'bugun' | 'hafta' | 'sonra' {
  if (gorev.gun === bugun || (sonTarihGunu !== null && sonTarihGunu <= bugun)) {
    return 'bugun'
  }
  if (
    gorev.hafta === buHaftaBas ||
    (gorev.gun !== null && gorev.gun <= buHaftaSon) ||
    (sonTarihGunu !== null && sonTarihGunu <= buHaftaSon)
  ) {
    return 'hafta'
  }
  return 'sonra'
}

/** Görevin şu anki güne göre hangi bölümde gösterileceğini belirler. */
export function gorevBolumu(
  gorev: Gorev,
  bugun: GunAnahtari,
  simdi: Date,
  ayarlar: GorevAyarlari,
): GorevBolumu {
  const simdiMs = simdi.getTime()
  if (Number.isNaN(simdiMs)) {
    throw new RangeError('Geçersiz zaman')
  }
  const buHaftaBas = haftaBaslangici(bugun)
  const buHaftaSon = haftaSonu(bugun)
  const sonTarihGunu =
    gorev.sonTarihMs === null
      ? null
      : gunAnahtari(new Date(gorev.sonTarihMs), ayarlar.gunBaslangici, ayarlar.saatDilimi)

  if (gorev.yapildiMs === null) {
    if (planGecikmeNedeni(gorev, bugun, simdiMs) !== null) return 'geciken'
    return planBolumu(gorev, bugun, buHaftaBas, buHaftaSon, sonTarihGunu)
  }

  const yapildiGunu = gunAnahtari(
    new Date(gorev.yapildiMs),
    ayarlar.gunBaslangici,
    ayarlar.saatDilimi,
  )

  if (gorev.gun === null && gorev.hafta === null && gorev.sonTarihMs === null) {
    return yapildiGunu < buHaftaBas ? 'biten' : 'sonra'
  }

  if (planGecikmeNedeni(gorev, bugun, simdiMs) === null) {
    return planBolumu(gorev, bugun, buHaftaBas, buHaftaSon, sonTarihGunu)
  }

  // Son tarihi bugün olup saati geçmiş bitmiş görev gün sonuna dek 'bugun'da kalır.
  if (sonTarihGunu === bugun) return 'bugun'

  if (yapildiGunu >= bugun) return 'bugun'
  if (yapildiGunu >= buHaftaBas) return 'hafta'
  return 'biten'
}

function siraZamaniMs(gorev: Gorev, ayarlar: GorevAyarlari): number {
  let enErken = Number.POSITIVE_INFINITY
  if (gorev.sonTarihMs !== null) {
    enErken = Math.min(enErken, gorev.sonTarihMs)
  }
  if (gorev.gun !== null) {
    enErken = Math.min(enErken, gunPenceresiMs(gorev.gun, ayarlar).bitisMs - 1)
  }
  if (gorev.hafta !== null) {
    enErken = Math.min(enErken, gunPenceresiMs(haftaSonu(gorev.hafta), ayarlar).bitisMs - 1)
  }
  return enErken
}

function idKarsilastir(a: string, b: string): number {
  if (a < b) return -1
  if (a > b) return 1
  return 0
}

/** Görevleri bölümlerine ayırır ve her bölümü kendi sıralama kuralına göre sıralar. */
export function gorevleriGrupla(
  gorevler: readonly Gorev[],
  bugun: GunAnahtari,
  simdi: Date,
  ayarlar: GorevAyarlari,
): Record<GorevBolumu, Gorev[]> {
  const gruplar: Record<GorevBolumu, Gorev[]> = {
    geciken: [],
    bugun: [],
    hafta: [],
    sonra: [],
    biten: [],
  }

  for (const gorev of gorevler) {
    gruplar[gorevBolumu(gorev, bugun, simdi, ayarlar)].push(gorev)
  }

  const zamanlar = new Map<Gorev, number>()
  const zamanAl = (gorev: Gorev): number => {
    const kayitli = zamanlar.get(gorev)
    if (kayitli !== undefined) return kayitli
    const deger = siraZamaniMs(gorev, ayarlar)
    zamanlar.set(gorev, deger)
    return deger
  }

  const normalKarsilastir = (a: Gorev, b: Gorev): number => {
    const aBitti = a.yapildiMs !== null ? 1 : 0
    const bBitti = b.yapildiMs !== null ? 1 : 0
    if (aBitti !== bBitti) return aBitti - bBitti

    const zA = zamanAl(a)
    const zB = zamanAl(b)
    if (zA !== zB) return zA < zB ? -1 : 1

    if (a.olusturulduMs !== b.olusturulduMs) return a.olusturulduMs - b.olusturulduMs
    return idKarsilastir(a.id, b.id)
  }

  gruplar.geciken.sort(normalKarsilastir)
  gruplar.bugun.sort(normalKarsilastir)
  gruplar.hafta.sort(normalKarsilastir)
  gruplar.sonra.sort(normalKarsilastir)
  gruplar.biten.sort((a, b) => {
    const aMs = a.yapildiMs ?? 0
    const bMs = b.yapildiMs ?? 0
    if (aMs !== bMs) return bMs - aMs
    if (a.olusturulduMs !== b.olusturulduMs) return a.olusturulduMs - b.olusturulduMs
    return idKarsilastir(a.id, b.id)
  })

  return gruplar
}

/** İş adını karşılaştırma anahtarına indirger (`trim` + `tr-TR` küçük harf; boşsa `''`). */
export function isAnahtari(isAdi: string): string {
  return isAdi.trim().toLocaleLowerCase('tr-TR')
}

/** Boş olmayan iş adlarına göre biten/toplam görev sayılarını hesaplar. */
export function isIlerlemeleri(gorevler: readonly Gorev[]): Map<string, IsIlerlemesi> {
  const sonuc = new Map<string, IsIlerlemesi>()
  for (const gorev of gorevler) {
    const anahtar = isAnahtari(gorev.isAdi)
    if (anahtar === '') continue
    const mevcut = sonuc.get(anahtar) ?? { biten: 0, toplam: 0 }
    sonuc.set(anahtar, {
      biten: mevcut.biten + (gorev.yapildiMs !== null ? 1 : 0),
      toplam: mevcut.toplam + 1,
    })
  }
  return sonuc
}

/** Bitmemiş görevlerin tahmini süre (dakika) toplamını döndürür. */
export function kalanDakika(gorevler: readonly Gorev[]): number {
  let toplam = 0
  for (const gorev of gorevler) {
    if (gorev.yapildiMs === null && gorev.tahminiDk !== null) {
      toplam += gorev.tahminiDk
    }
  }
  return toplam
}

/** Takvim tarihi (`YYYY-MM-DD`) ve duvar saatini (`HH:MM`, 00:00-23:59) epoch ms'ye çevirir. */
export function sonTarihYap(tarih: GunAnahtari, saat: string, saatDilimi: string): number {
  const dakika = saatDakika(saat)
  return duvarSaatiMs(tarih, dakika, saatDilimi)
}

/** Epoch ms'yi saat dilimindeki takvim günü ve `HH:MM` duvar saatine çözer (`sonTarihYap` tersi). */
export function sonTarihCoz(ms: number, saatDilimi: string): { tarih: GunAnahtari; saat: string } {
  if (!Number.isFinite(ms)) {
    throw new RangeError('Geçersiz zaman')
  }
  const zaman = new Date(ms)
  const tarih = gunAnahtari(zaman, '00:00', saatDilimi)
  const toplamDk = yerelDakika(zaman, saatDilimi)
  const saatHane = String(Math.floor(toplamDk / 60)).padStart(2, '0')
  const dkHane = String(toplamDk % 60).padStart(2, '0')
  return { tarih, saat: `${saatHane}:${dkHane}` }
}
