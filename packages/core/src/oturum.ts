import {
  gecePenceresiMs,
  gunAnahtari,
  gunAraligi,
  gunEkle,
  gunPenceresiMs,
  type GunAnahtari,
} from './gun.ts'
import type { OturumMetrikKurali } from './metrikler.ts'
import { calismaSinirlari, tasmayaUyanKategori } from './tasma.ts'
import type { Ayarlar, Oturum, OturumKategorisi } from './tipler.ts'
import { kanonikUygulama } from './uygulamalar.ts'

export const DAKIKA_MS = 60_000

export interface ZamanAraligi {
  baslangicMs: number
  bitisMs: number
}

export interface GunlukOturumDilimi {
  kategori: OturumKategorisi
  kanonikUygulama: string | null
  baslangicMs: number
  bitisMs: number
}

/** İki yarı-açık zaman aralığının `[baslangicMs, bitisMs)` kesişimini döndürür; boşsa `null`. */
export function aralikKesisimi(aralik: ZamanAraligi, pencere: ZamanAraligi): ZamanAraligi | null {
  if (
    !Number.isFinite(aralik.baslangicMs) ||
    !Number.isFinite(aralik.bitisMs) ||
    !Number.isFinite(pencere.baslangicMs) ||
    !Number.isFinite(pencere.bitisMs)
  ) {
    return null
  }
  const baslangicMs = Math.max(Math.round(aralik.baslangicMs), Math.round(pencere.baslangicMs))
  const bitisMs = Math.min(Math.round(aralik.bitisMs), Math.round(pencere.bitisMs))
  if (bitisMs <= baslangicMs) return null
  return { baslangicMs, bitisMs }
}

/**
 * Verilen aralıkları sıralar, örtüşen ve bitişik (`sonraki.baslangicMs <= mevcut.bitisMs`) olanları
 * tek aralıkta birleştirir (CLAUDE.md §2, §6: çift sayma yok).
 */
export function araliklariBirlestir(araliklar: readonly ZamanAraligi[]): ZamanAraligi[] {
  const gecerliler: ZamanAraligi[] = []
  for (const a of araliklar) {
    if (!Number.isFinite(a.baslangicMs) || !Number.isFinite(a.bitisMs)) continue
    const baslangicMs = Math.round(a.baslangicMs)
    const bitisMs = Math.round(a.bitisMs)
    if (bitisMs > baslangicMs) {
      gecerliler.push({ baslangicMs, bitisMs })
    }
  }

  if (gecerliler.length <= 1) return gecerliler

  gecerliler.sort((a, b) => a.baslangicMs - b.baslangicMs || a.bitisMs - b.bitisMs)

  const ilk = gecerliler[0]
  if (!ilk) return []
  const birlesik: ZamanAraligi[] = [{ baslangicMs: ilk.baslangicMs, bitisMs: ilk.bitisMs }]

  for (let i = 1; i < gecerliler.length; i += 1) {
    const siradaki = gecerliler[i]
    const son = birlesik[birlesik.length - 1]
    if (!siradaki || !son) continue

    if (siradaki.baslangicMs <= son.bitisMs) {
      if (siradaki.bitisMs > son.bitisMs) {
        son.bitisMs = siradaki.bitisMs
      }
    } else {
      birlesik.push({ baslangicMs: siradaki.baslangicMs, bitisMs: siradaki.bitisMs })
    }
  }

  return birlesik
}

/** Aralık birleşiminin toplam süresini tam sayı milisaniye (`toplamMs`) olarak döndürür. */
export function birlesikSureMs(araliklar: readonly ZamanAraligi[]): number {
  let toplamMs = 0
  for (const aralik of araliklariBirlestir(araliklar)) {
    toplamMs += aralik.bitisMs - aralik.baslangicMs
  }
  return toplamMs
}

/**
 * Tüm oturumları mantıksal gün sınırlarında (`ayarlar.gunBaslangici`) bölerek günlere göre dizinler.
 * Yalnızca en az bir pozitif süreli oturum dilimi içeren günler haritada yer alır (K1: oturum telemetrisi varlığı).
 *
 * Gece taşması açıksa `ders` ve `satranc`, saat sınırı yerine o gecenin çalışma sınırında bölünür
 * (bkz. `tasma.ts`); diğer kategoriler her zaman `gunBaslangici`nde bölünür.
 */
export function oturumlariGunlereDilimle(
  oturumlar: readonly Oturum[],
  ayarlar: Pick<Ayarlar, 'gunBaslangici' | 'saatDilimi' | 'geceTasmasiBaslangic'>,
): ReadonlyMap<GunAnahtari, readonly GunlukOturumDilimi[]> {
  const harita = new Map<GunAnahtari, GunlukOturumDilimi[]>()
  if (oturumlar.length === 0) return harita

  const gunPencereOnbellegi = new Map<GunAnahtari, ZamanAraligi>()
  const pencereAl = (gun: GunAnahtari): ZamanAraligi => {
    let p = gunPencereOnbellegi.get(gun)
    if (!p) {
      p = gunPenceresiMs(gun, ayarlar)
      gunPencereOnbellegi.set(gun, p)
    }
    return p
  }

  const sinirlar = ayarlar.geceTasmasiBaslangic ? calismaSinirlari(oturumlar, ayarlar) : null

  for (const oturum of oturumlar) {
    if (!Number.isFinite(oturum.baslangicMs) || !Number.isFinite(oturum.bitisMs)) continue
    const baslangicMs = Math.round(oturum.baslangicMs)
    const bitisMs = Math.round(oturum.bitisMs)
    if (bitisMs <= baslangicMs) continue

    const ilkGun = gunAnahtari(new Date(baslangicMs), ayarlar.gunBaslangici, ayarlar.saatDilimi)
    const sonGun = gunAnahtari(new Date(bitisMs - 1), ayarlar.gunBaslangici, ayarlar.saatDilimi)
    const kanonik = kanonikUygulama(oturum.uygulama)

    const calismaSiniri = tasmayaUyanKategori(oturum.kategori) ? sinirlar : null
    // Sınır yalnızca ileri kayar: 04:00'ten sonra başlayan ders de bir önceki güne düşebilir.
    const ilkAday = calismaSiniri ? gunEkle(ilkGun, -1) : ilkGun

    for (const gun of gunAraligi(ilkAday, sonGun)) {
      const pencere = calismaSiniri
        ? {
            baslangicMs: calismaSiniri.sinirMs(gun),
            bitisMs: calismaSiniri.sinirMs(gunEkle(gun, 1)),
          }
        : pencereAl(gun)
      const kesik = aralikKesisimi({ baslangicMs, bitisMs }, pencere)
      if (!kesik) continue

      const dilim: GunlukOturumDilimi = {
        kategori: oturum.kategori,
        kanonikUygulama: kanonik,
        baslangicMs: kesik.baslangicMs,
        bitisMs: kesik.bitisMs,
      }
      const mevcut = harita.get(gun)
      if (mevcut) {
        mevcut.push(dilim)
      } else {
        harita.set(gun, [dilim])
      }
    }
  }

  return harita
}

/**
 * Tek bir güne ait oturum dilimlerinden verilen metrik kuralına uyan birleşik süreyi (`toplamMs`) hesaplar.
 * Gece kuralı (`pencere === 'gece'`) için aralıkları `[geceBaslangici, ertesi gunBaslangici)` penceresine kırpar.
 */
export function gunlukOturumSuresiMs(
  dilimler: readonly GunlukOturumDilimi[],
  kural: OturumMetrikKurali,
  gun: GunAnahtari,
  ayarlar: Pick<Ayarlar, 'gunBaslangici' | 'geceBaslangici' | 'saatDilimi'>,
  gecePenceresi?: ZamanAraligi,
): number {
  const pencere = kural.pencere === 'gece' ? (gecePenceresi ?? gecePenceresiMs(gun, ayarlar)) : null
  const adaylar: ZamanAraligi[] = []

  for (const dilim of dilimler) {
    if (kural.kategori !== undefined && dilim.kategori !== kural.kategori) continue
    if (kural.kanonikUygulama !== undefined && dilim.kanonikUygulama !== kural.kanonikUygulama) {
      continue
    }

    if (pencere !== null) {
      const kesik = aralikKesisimi(dilim, pencere)
      if (kesik) adaylar.push(kesik)
    } else {
      adaylar.push(dilim)
    }
  }

  return birlesikSureMs(adaylar)
}
