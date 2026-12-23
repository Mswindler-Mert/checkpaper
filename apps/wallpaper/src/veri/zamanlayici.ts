import { useEffect, useState } from 'react'

/** Bir sonraki dakika sınırına (+50ms güvenlik payı) kalan süreyi hesaplar (`[50, 60_050]` ms). */
export function sonrakiDakikaBeklemeMs(simdiMs: number): number {
  const kalan = ((simdiMs % 60_000) + 60_000) % 60_000
  return 60_000 - kalan + 50
}

/** Bir sonraki yoklama zamanına kalan bekleme süresini döndürür (geçmişse `0`). */
export function sonrakiYoklamaBeklemeMs(simdiMs: number, sonrakiMs: number): number {
  return Math.max(0, sonrakiMs - simdiMs)
}

/**
 * Dakika sınırına hizalı tek bir `setTimeout` ile güncellenen zaman damgası (`Date.now()`).
 * Görünüm gizliyken (`visibilityState === 'hidden'`) tamamen durur; görünür olduğunda veya
 * pencere odaklandığında anında güncellenip tek zamanlayıcıyı yeniden kurar.
 */
export function useDakikaDamgasi(): number {
  const [simdi, setSimdi] = useState(() => Date.now())

  useEffect(() => {
    let zamanlayici: number | null = null

    const temizle = () => {
      if (zamanlayici !== null) {
        window.clearTimeout(zamanlayici)
        zamanlayici = null
      }
    }

    const guncelle = () => {
      const yeni = Date.now()
      setSimdi((onceki) =>
        Math.floor(yeni / 60_000) === Math.floor(onceki / 60_000) ? onceki : yeni,
      )
    }

    const kur = () => {
      temizle()
      if (document.visibilityState === 'hidden') return
      zamanlayici = window.setTimeout(() => {
        zamanlayici = null
        setSimdi(Date.now())
        kur()
      }, sonrakiDakikaBeklemeMs(Date.now()))
    }

    const gorunurlukDegisti = () => {
      if (document.visibilityState === 'hidden') {
        temizle()
      } else {
        guncelle()
        kur()
      }
    }

    const odaklandi = () => {
      if (document.visibilityState === 'hidden') return
      guncelle()
      kur()
    }

    guncelle()
    kur()
    document.addEventListener('visibilitychange', gorunurlukDegisti)
    window.addEventListener('focus', odaklandi)

    return () => {
      temizle()
      document.removeEventListener('visibilitychange', gorunurlukDegisti)
      window.removeEventListener('focus', odaklandi)
    }
  }, [])

  return simdi
}
