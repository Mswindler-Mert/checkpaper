import {
  aktifGun,
  durumOzeti,
  type DurumOzeti,
  type Girdi,
  type GunAnahtari,
} from '@checkpaper/core'

interface OnbellekGirdisi {
  bugun: GunAnahtari
  ozet: DurumOzeti
}

const OZET_ONBELLEGI = new WeakMap<Girdi, OnbellekGirdisi>()

/**
 * `durumOzeti` yalnızca `girdi` referansına ve gösterilen güne (`aktifGun`) bağlıdır.
 * Aynı gün içindeki dakikalık saat/tempo yenilemelerinde aynı `DurumOzeti` referansını döndürür;
 * gün dönümünde (04:00; gece bloğu sürüyorsa blok bitince, en geç 07:00) veya yeni `Girdi` geldiğinde yeniden hesaplar.
 */
export function ozetAl(girdi: Girdi, simdiMs: number): DurumOzeti {
  const zaman = new Date(simdiMs)
  const bugunGunu = aktifGun(zaman, girdi.ayarlar, girdi.oturumlar)
  const kayit = OZET_ONBELLEGI.get(girdi)
  if (kayit && kayit.bugun === bugunGunu) {
    return kayit.ozet
  }
  const ozet = durumOzeti(girdi, zaman)
  OZET_ONBELLEGI.set(girdi, { bugun: bugunGunu, ozet })
  return ozet
}
