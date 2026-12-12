import { bugun, sonrakiGunSiniri, type Ayarlar, type GunAnahtari } from '@checkpaper/core'
import { useEffect, useState } from 'react'

/**
 * Kullanıcı ayarlarına göre şu anki mantıksal günü ve zamanı döndürür.
 * Dakikada bir, sekme görünür olduğunda ve tam gün sınırında (`gun_baslangici`) otomatik yenilenir.
 */
export function useBugun(ayarlar: Ayarlar): { bugun: GunAnahtari; simdi: Date } {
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

  return {
    bugun: bugun(simdi, ayarlar),
    simdi,
  }
}
