// Harici API'lerin (Hevy, Chess.com) ham yanıtlarını günlük `daily_metrics` satırlarına çeviren saf
// fonksiyonlar. Ağ çağrısı yoktur; Edge Function `cekici` bunları kullanır.
import { ANTRENMAN_TUR_METRIKLERI, antrenmanTuruCoz } from './antrenman.ts'
import { bugun, gunAnahtari, gunEkle, gunPenceresiMs, type GunAnahtari } from './gun.ts'
import type { Ayarlar } from './tipler.ts'

type GunAyarlari = Pick<Ayarlar, 'gunBaslangici' | 'saatDilimi'>

export const HEVY_KAYNAGI = 'hevy'
export const CHESS_COM_KAYNAGI = 'chess_com'

export const HEVY_SAYAC_METRIGI = 'antrenman_sayisi'
export const HEVY_METRIKLERI: readonly string[] = Object.freeze([
  HEVY_SAYAC_METRIGI,
  ...Object.values(ANTRENMAN_TUR_METRIKLERI),
])
export const CHESS_COM_METRIGI = 'satranc_oyun'
export const CHESS_COM_METRIKLERI: readonly string[] = Object.freeze([CHESS_COM_METRIGI])

/** Senkron penceresi en az 1, en çok bu kadar mantıksal gün olabilir (SQL tarafında da sınırlıdır). */
export const SENKRON_EN_COK_GUN = 35
export const SENKRON_VARSAYILAN_GUN = 3

const GUN_MS = 24 * 60 * 60 * 1000

export interface SenkronPenceresi {
  ilk: GunAnahtari
  son: GunAnahtari
  baslangicMs: number
  bitisMs: number
}

export interface SenkronSatiri {
  tarih: GunAnahtari
  metrik: string
  deger: number
}

/** `son` = bugünün mantıksal günü, `ilk` = `geriGun` gün öncesine dahil başlangıç. */
export function senkronPenceresi(
  simdi: Date,
  ayarlar: GunAyarlari,
  geriGun: number = SENKRON_VARSAYILAN_GUN,
): SenkronPenceresi {
  if (!Number.isInteger(geriGun) || geriGun < 1 || geriGun > SENKRON_EN_COK_GUN) {
    throw new RangeError(`geriGun 1..${SENKRON_EN_COK_GUN} aralığında tam sayı olmalı: ${geriGun}`)
  }
  const son = bugun(simdi, ayarlar)
  const ilk = gunEkle(son, -(geriGun - 1))
  return {
    ilk,
    son,
    baslangicMs: gunPenceresiMs(ilk, ayarlar).baslangicMs,
    bitisMs: gunPenceresiMs(son, ayarlar).bitisMs,
  }
}

function pencerede(gun: GunAnahtari, pencere: SenkronPenceresi): boolean {
  return gun >= pencere.ilk && gun <= pencere.son
}

function sirala(satirlar: SenkronSatiri[]): SenkronSatiri[] {
  return satirlar.sort((a, b) =>
    a.tarih !== b.tarih
      ? a.tarih < b.tarih
        ? -1
        : 1
      : a.metrik < b.metrik
        ? -1
        : a.metrik > b.metrik
          ? 1
          : 0,
  )
}

// ---------------------------------------------------------------------------
//  Hevy
// ---------------------------------------------------------------------------

export interface HevyAntrenmani {
  id?: string | null
  title?: string | null
  start_time?: string | null
}

/**
 * Hevy antrenmanlarını mantıksal güne (başlangıç saatine göre, 04:00 sınırı) yazar:
 * her gün için `antrenman_sayisi` ve başlığından türü anlaşılanlar için tür metriği.
 * Aynı `id` iki kez gelirse bir kez sayılır. Pencere dışı ve geçersiz tarihli kayıtlar atlanır.
 */
export function hevyGunlukSatirlari(
  antrenmanlar: readonly HevyAntrenmani[],
  ayarlar: GunAyarlari,
  pencere: SenkronPenceresi,
): SenkronSatiri[] {
  const gorulen = new Set<string>()
  const sayimlar = new Map<string, SenkronSatiri>()

  const ekle = (tarih: GunAnahtari, metrik: string) => {
    const anahtar = `${tarih}\u0000${metrik}`
    const mevcut = sayimlar.get(anahtar)
    if (mevcut) mevcut.deger += 1
    else sayimlar.set(anahtar, { tarih, metrik, deger: 1 })
  }

  for (const antrenman of antrenmanlar) {
    if (typeof antrenman.id === 'string' && antrenman.id !== '') {
      if (gorulen.has(antrenman.id)) continue
      gorulen.add(antrenman.id)
    }
    if (typeof antrenman.start_time !== 'string') continue
    const baslangic = new Date(antrenman.start_time)
    if (Number.isNaN(baslangic.getTime())) continue
    const tarih = gunAnahtari(baslangic, ayarlar.gunBaslangici, ayarlar.saatDilimi)
    if (!pencerede(tarih, pencere)) continue

    ekle(tarih, HEVY_SAYAC_METRIGI)
    const tur = antrenmanTuruCoz(antrenman.title)
    if (tur !== null) ekle(tarih, ANTRENMAN_TUR_METRIKLERI[tur])
  }
  return sirala([...sayimlar.values()])
}

// ---------------------------------------------------------------------------
//  Chess.com
// ---------------------------------------------------------------------------

export interface ChessComOyunu {
  /** Unix saniyesi (UTC). */
  end_time?: number | null
  uuid?: string | null
  url?: string | null
}

export interface ChessComAyi {
  yil: number
  /** 1-12 */
  ay: number
}

/**
 * Pencereyi kapsayan Chess.com aylık arşivleri (UTC aya göre). Arşivler UTC aya göre bölündüğünden
 * ve mantıksal gün 04:00 (İstanbul) = 01:00 UTC'de başladığından ayın ilk saatlerindeki oyunlar
 * önceki mantıksal güne (ve çoğu zaman önceki UTC aya) ait olabilir; bu yüzden pencerenin 1 gün
 * öncesinden başlanır. Böylece ay başında önceki ay arşivi de her zaman kontrol edilir.
 */
export function chessComAyAnahtarlari(pencere: SenkronPenceresi): ChessComAyi[] {
  const ilk = new Date(pencere.baslangicMs - GUN_MS)
  const son = new Date(pencere.bitisMs)
  const aylar: ChessComAyi[] = []
  let yil = ilk.getUTCFullYear()
  let ay = ilk.getUTCMonth() + 1
  const sonYil = son.getUTCFullYear()
  const sonAy = son.getUTCMonth() + 1
  while (yil < sonYil || (yil === sonYil && ay <= sonAy)) {
    aylar.push({ yil, ay })
    ay += 1
    if (ay > 12) {
      ay = 1
      yil += 1
    }
  }
  return aylar
}

/** Oyun bitiş anına göre (UTC saniye → mantıksal gün) günlük oyun sayısı. Tekrarlar `uuid`/`url` ile elenir. */
export function chessComGunlukSatirlari(
  oyunlar: readonly ChessComOyunu[],
  ayarlar: GunAyarlari,
  pencere: SenkronPenceresi,
): SenkronSatiri[] {
  const gorulen = new Set<string>()
  const sayimlar = new Map<GunAnahtari, number>()

  for (const oyun of oyunlar) {
    const kimlik = oyun.uuid || oyun.url
    if (kimlik) {
      if (gorulen.has(kimlik)) continue
      gorulen.add(kimlik)
    }
    if (typeof oyun.end_time !== 'number' || !Number.isFinite(oyun.end_time)) continue
    const bitis = new Date(oyun.end_time * 1000)
    if (Number.isNaN(bitis.getTime())) continue
    const tarih = gunAnahtari(bitis, ayarlar.gunBaslangici, ayarlar.saatDilimi)
    if (!pencerede(tarih, pencere)) continue
    sayimlar.set(tarih, (sayimlar.get(tarih) ?? 0) + 1)
  }

  return sirala(
    [...sayimlar.entries()].map(([tarih, deger]) => ({ tarih, metrik: CHESS_COM_METRIGI, deger })),
  )
}
