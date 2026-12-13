import type { GunAnahtari } from './gun.ts'
import type { Kart } from './ozet.ts'

/** Kartın "tamamlandı" (üstü çizili) sayılma kuralı: `en_cok` hedef yalnızca gün kapanınca kesinleşir. */
export function kartTamamlandiMi(kart: Pick<Kart, 'sonuc' | 'kesin' | 'yon'>): boolean {
  return kart.sonuc === 'tam' && (kart.kesin || kart.yon === 'en_az')
}

/** Bir anda tamamlanmış kartların ve gün halkasının özeti; iki an karşılaştırılarak kutlama kararı verilir. */
export interface TamamlanmaAnligi {
  gun: GunAnahtari
  tamamlananlar: ReadonlySet<string>
  gunTam: boolean
}

export interface TamamlanmaFarki {
  yeniKartlar: string[]
  gunTamamlandi: boolean
}

export function tamamlanmaAnligi(ozet: {
  bugun: GunAnahtari
  gunHalkasi: string
  gunlukKartlar: readonly Kart[]
  haftalikKartlar: readonly Kart[]
}): TamamlanmaAnligi {
  const tamamlananlar = new Set<string>()
  for (const kart of [...ozet.gunlukKartlar, ...ozet.haftalikKartlar]) {
    if (kartTamamlandiMi(kart)) tamamlananlar.add(kart.hedefId)
  }
  return { gun: ozet.bugun, tamamlananlar, gunTam: ozet.gunHalkasi === 'tam' }
}

/**
 * Önceki ve şimdiki an arasında yeni tamamlananları bulur. Önceki an yoksa (ilk yükleme) ya da gün
 * değiştiyse karşılaştırma yapılmaz: açılışta ve gün dönümünde kutlama olmaz.
 */
export function tamamlanmaFarki(
  onceki: TamamlanmaAnligi | null,
  simdiki: TamamlanmaAnligi,
): TamamlanmaFarki {
  if (onceki === null || onceki.gun !== simdiki.gun) {
    return { yeniKartlar: [], gunTamamlandi: false }
  }
  const yeniKartlar = [...simdiki.tamamlananlar].filter((id) => !onceki.tamamlananlar.has(id))
  return { yeniKartlar, gunTamamlandi: simdiki.gunTam && !onceki.gunTam }
}
