import {
  aktifGun,
  sonrakiGunSiniri,
  type Ayarlar,
  type GunAnahtari,
  type Oturum,
} from '@checkpaper/core'
import { useEffect, useMemo, useState } from 'react'

const OTURUM_YOK: readonly Oturum[] = []

/**
 * Kullanıcı ayarlarına göre şu anki mantıksal günü ve zamanı döndürür.
 * Dakikada bir, sekme görünür olduğunda ve tam gün sınırında (`gun_baslangici`) otomatik yenilenir.
 *
 * `oturumlar` verilirse gece taşması da uygulanır: ders bloğu 04:00'ü aşarak sürüyorsa gün hâlâ
 * dündür. Oturumlar yüklenmeden (ör. sorgu penceresi hesabında) yalnızca saat esas alınır.
 */
export function useBugun(
  ayarlar: Ayarlar,
  oturumlar: readonly Oturum[] = OTURUM_YOK,
): { bugun: GunAnahtari; simdi: Date } {
  const [simdi, setSimdi] = useState(() => new Date())

  useEffect(() => {
    const yenile = () => setSimdi(new Date())

    const dakikaZamanlayici = window.setInterval(yenile, 60_000)

    const sinirAni = sonrakiGunSiniri(new Date(), ayarlar)
    const kalanMs = Math.max(100, Math.min(86_400_000, sinirAni.getTime() - Date.now() + 100))
    const sinirZamanlayici = window.setTimeout(yenile, kalanMs)

    const gorunurlukDinle = () => {
      if (document.visibilityState === 'visible') yenile()
    }
    document.addEventListener('visibilitychange', gorunurlukDinle)

    return () => {
      window.clearInterval(dakikaZamanlayici)
      window.clearTimeout(sinirZamanlayici)
      document.removeEventListener('visibilitychange', gorunurlukDinle)
    }
  }, [ayarlar])

  const bugun = useMemo(() => aktifGun(simdi, ayarlar, oturumlar), [simdi, ayarlar, oturumlar])
  return { bugun, simdi }
}
