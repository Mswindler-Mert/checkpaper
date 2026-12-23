import {
  bugun as bugunHesapla,
  gunBaslangiciDakika,
  isoHaftaGunu,
  yerelDakika,
  type GunAnahtari,
} from './gun.ts'
import { bitisSaatiDakika, mantiksalGunDakikasi, saatDakika } from './saat.ts'
import type { Ayarlar, Periyot, Sonuc, Yon } from './tipler.ts'

/**
 * "Yolunda mısın" temposu (CLAUDE.md §6). Renkler: yeşil `yolunda`, turuncu `geride`,
 * kırmızı `yetismez` (bu hızla yetişmez / limit aşıldı).
 */
export type TempoDurumu = 'yolunda' | 'geride' | 'yetismez'

/** `en_az` hedefte beklenen ilerlemenin altında kalınabilecek pay (tam eşiğin oranı). */
export const TEMPO_TOLERANS = 0.1
/** Kalan süre için gereken hız, planlanan (düz çizgi) hızın bu katını aşarsa `yetismez`. */
export const TEMPO_YETISME_CARPANI = 2
/** `en_cok` hedeflerde limitin bu oranından sonra `geride` (turuncu) olur. */
export const EN_COK_UYARI_ORANI = 0.8

export interface TempoKarti {
  periyot: Periyot
  yon: Yon
  deger: number | undefined
  tamEsik: number
  sonuc: Sonuc
}

export interface TempoSonucu {
  durum: TempoDurumu
  /** `en_az` hedefte, şu ana kadar beklenen ilerlemenin tam eşiğe oranı (`0..1`); `en_cok`ta `null`. */
  beklenenOran: number | null
}

const TAM_GUN_DAKIKA = 24 * 60

/**
 * Uyanık saatlerin (varsayılan 08:00-24:00) ne kadarının geçtiğini `0..1` olarak verir.
 * Uyanık penceresi gece yarısını geçebilir; hesap mantıksal gün (`gunBaslangici`) üzerinden yapılır.
 * Ayarlar tutarsızsa tüm mantıksal güne yayılır.
 */
export function gunIlerlemesi(simdi: Date, ayarlar: Ayarlar): number {
  const gunBasDk = gunBaslangiciDakika(ayarlar.gunBaslangici)
  let basDk = 0
  let bitDk = TAM_GUN_DAKIKA
  try {
    const bas = mantiksalGunDakikasi(saatDakika(ayarlar.uyanikBaslangic), gunBasDk)
    const bit = mantiksalGunDakikasi(bitisSaatiDakika(ayarlar.uyanikBitis), gunBasDk, true)
    if (bit > bas) {
      basDk = bas
      bitDk = bit
    }
  } catch {
    // Geçersiz uyanık saatleri: tüm gün esas alınır.
  }
  const simdiDk = mantiksalGunDakikasi(yerelDakika(simdi, ayarlar.saatDilimi), gunBasDk)
  const oran = (simdiDk - basDk) / (bitDk - basDk)
  return Math.min(1, Math.max(0, oran))
}

/**
 * Bugünün kartı için tempo.
 * - Günlük hedef: beklenen ilerleme uyanık saatlere doğrusal yayılır; haftalık hedef: pazartesiden
 *   bugüne geçen gün + bugünün uyanık oranı, 7 güne bölünür.
 * - `en_az`: değer, beklenenin `TEMPO_TOLERANS` payı altına inmediyse yeşil. Gerisinde kalınırsa kalan
 *   sürede gereken hız planlanan hızın `TEMPO_YETISME_CARPANI` katını aşıyorsa kırmızı, yoksa turuncu.
 * - `en_cok`: limitin %80'ine kadar yeşil, limite kadar turuncu, aşım kırmızı.
 *
 * `gosterilenGun`: gece bloğu sürerken ekran saate göre dünü gösterir; o günün uyanık saatleri bitmiştir.
 */
export function tempoHesapla(
  kart: TempoKarti,
  simdi: Date,
  ayarlar: Ayarlar,
  gosterilenGun?: GunAnahtari,
): TempoSonucu {
  const deger = kart.deger ?? 0

  if (kart.yon === 'en_cok') {
    const limit = kart.tamEsik
    let durum: TempoDurumu = 'yolunda'
    if (deger > limit) durum = 'yetismez'
    else if (limit > 0 && deger >= limit * EN_COK_UYARI_ORANI) durum = 'geride'
    return { durum, beklenenOran: null }
  }

  const saatGunu = bugunHesapla(simdi, ayarlar)
  const kartGunu = gosterilenGun ?? saatGunu
  const gun = kartGunu < saatGunu ? 1 : gunIlerlemesi(simdi, ayarlar)
  const gecen = kart.periyot === 'haftalik' ? (isoHaftaGunu(kartGunu) - 1 + gun) / 7 : gun

  if (kart.tamEsik <= 0 || deger >= kart.tamEsik) {
    return { durum: 'yolunda', beklenenOran: gecen }
  }

  const beklenen = kart.tamEsik * gecen
  if (deger >= beklenen - kart.tamEsik * TEMPO_TOLERANS) {
    return { durum: 'yolunda', beklenenOran: gecen }
  }

  const kalan = 1 - gecen
  if (kalan <= 0) {
    return { durum: kart.sonuc === 'bronz' ? 'geride' : 'yetismez', beklenenOran: gecen }
  }
  const gerekenCarpan = (1 - deger / kart.tamEsik) / kalan
  return {
    durum: gerekenCarpan > TEMPO_YETISME_CARPANI ? 'yetismez' : 'geride',
    beklenenOran: gecen,
  }
}

/** Tempo durumunun kısa Türkçe etiketi (yöne duyarlı). */
export function tempoEtiketi(durum: TempoDurumu, yon: Yon): string {
  if (yon === 'en_cok') {
    return durum === 'yolunda' ? 'Güvende' : durum === 'geride' ? 'Limite yakın' : 'Limit aşıldı'
  }
  return durum === 'yolunda' ? 'Yolunda' : durum === 'geride' ? 'Geride' : 'Yetişmez'
}
