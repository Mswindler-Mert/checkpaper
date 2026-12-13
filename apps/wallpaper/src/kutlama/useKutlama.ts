import {
  tamamlanmaAnligi,
  tamamlanmaFarki,
  type DurumOzeti,
  type TamamlanmaAnligi,
} from '@checkpaper/core'
import { useEffect, useRef, useState } from 'react'

export interface KutlamaDurumu {
  /** Az önce tamamlanan hedeflerin kimlikleri. */
  kartlar: ReadonlySet<string>
  /** Gün halkası az önce tama ulaştıysa `true`. */
  gun: boolean
}

const BOS: KutlamaDurumu = { kartlar: new Set(), gun: false }

/** Kutlama katmanının ekranda kalma süresi; CSS animasyonları (~1,4 sn) bitince kaldırılır. */
export const KUTLAMA_SURESI_MS = 1_800

/**
 * Özet değiştikçe önceki ile karşılaştırır: yeni tamamlanan hedef ya da gün halkası varsa kısa süreli
 * kutlama durumu döner. İlk yüklemede ve gün dönümünde kutlama yapılmaz (bkz. `tamamlanmaFarki`).
 */
export function useKutlama(ozet: DurumOzeti): KutlamaDurumu {
  const onceki = useRef<TamamlanmaAnligi | null>(null)
  const zamanlayici = useRef<number | undefined>(undefined)
  const [durum, setDurum] = useState<KutlamaDurumu>(BOS)

  useEffect(() => {
    const simdiki = tamamlanmaAnligi(ozet)
    const fark = tamamlanmaFarki(onceki.current, simdiki)
    onceki.current = simdiki
    if (fark.yeniKartlar.length === 0 && !fark.gunTamamlandi) return

    window.clearTimeout(zamanlayici.current)
    setDurum({ kartlar: new Set(fark.yeniKartlar), gun: fark.gunTamamlandi })
    zamanlayici.current = window.setTimeout(() => setDurum(BOS), KUTLAMA_SURESI_MS)
  }, [ozet])

  useEffect(() => () => window.clearTimeout(zamanlayici.current), [])

  return durum
}
