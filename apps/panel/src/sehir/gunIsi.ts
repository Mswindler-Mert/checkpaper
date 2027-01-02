import {
  gunEkle,
  isoHaftaGunu,
  kartTamamlandiMi,
  type DurumOzeti,
  type GorevOzeti,
  type GunAnahtari,
  type Halka,
} from '@checkpaper/core'

const KISA_GUNLER = ['', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'] as const
const SEHIR_GUNU = 7
const GUN_PENCERESI = 6
const EN_COK_PENCERE = 15

/** Bugünün işleri: görevler ve "en az" yönlü günlük hedefler. Limitler ("en çok") iş sayılmaz. */
export interface GunIsi {
  biten: number
  toplam: number
}

export interface SehirGunu {
  gun: GunAnahtari
  harf: string
  pencere: number
  yanan: number
  halka: Halka
  bugun: boolean
}

export function gunIsi(ozet: Pick<DurumOzeti, 'gunlukKartlar'>, gorevler: GorevOzeti): GunIsi {
  const hedefler = ozet.gunlukKartlar.filter((k) => k.yon === 'en_az')
  return {
    biten: gorevler.bugunBiten + hedefler.filter(kartTamamlandiMi).length,
    toplam: gorevler.bugunToplam + hedefler.length,
  }
}

/** Ekranın tek büyük cevabı: gün başında ne var, sonra ne kaldı. */
export function kalanMetni({ biten, toplam }: GunIsi): string {
  if (toplam === 0) return 'Bugün boş'
  if (biten >= toplam) return 'Bugünlük bitti'
  return biten === 0 ? `Bugün ${toplam} iş var` : `${toplam - biten} iş kaldı`
}

export function seriMetni(uzunluk: number): string {
  return uzunluk === 0 ? 'Seri bugün başlayabilir' : `${uzunluk} gün seri`
}

/** Son 7 günün binaları. Bugünün binasında her pencere bir iş; geçmiş günlerde halka kadar ışık. */
export function haftaSehri(
  bugun: GunAnahtari,
  isler: GunIsi,
  gunDurumlari: ReadonlyMap<GunAnahtari, Halka>,
): SehirGunu[] {
  return Array.from({ length: SEHIR_GUNU }, (_, i) => {
    const gun = gunEkle(bugun, i - (SEHIR_GUNU - 1))
    const harf = KISA_GUNLER[isoHaftaGunu(gun)]
    if (gun === bugun) {
      const pencere = Math.min(isler.toplam, EN_COK_PENCERE)
      // Sığmayan işlerde oran korunur; her şey bitmeden son ışık yanmaz.
      const yanan = isler.toplam === 0 ? 0 : Math.floor((isler.biten * pencere) / isler.toplam)
      return { gun, harf, pencere, yanan, halka: 'tam' as const, bugun: true }
    }
    const halka = gunDurumlari.get(gun) ?? 'notr'
    const yanan =
      halka === 'tam' || halka === 'kalkan'
        ? GUN_PENCERESI
        : halka === 'bronz'
          ? GUN_PENCERESI / 2
          : 0
    return { gun, harf, pencere: halka === 'notr' ? 0 : GUN_PENCERESI, yanan, halka, bugun: false }
  })
}

/** Aydınlık kısmı `oran` kadar olan ayın çizim yolu (0 boş, 1 dolunay). */
export function ayYolu(oran: number, r: number): string {
  const k = Math.min(1, Math.max(0, oran))
  if (k === 0) return ''
  if (k === 1) return `M0 ${-r}A${r} ${r} 0 1 1 0 ${r}A${r} ${r} 0 1 1 0 ${-r}Z`
  const e = Math.max(0.01, r * Math.abs(1 - 2 * k))
  return `M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${e.toFixed(2)} ${r} 0 0 ${k < 0.5 ? 0 : 1} 0 ${-r}Z`
}
