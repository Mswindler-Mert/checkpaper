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

export const BOS_KUTLAMA: KutlamaDurumu = { kartlar: new Set(), gun: false }

/** Kutlama katmanının ekranda kalma süresi; CSS animasyonları (~1,4 sn) bitince kaldırılır. */
export const KUTLAMA_SURESI_MS = 1_800

export interface KutlamaAdimiSonucu {
  durum: KutlamaDurumu
  zamanlayici: 'baslat' | 'temizle' | 'koru'
}

/**
 * Bir önceki ve şimdiki tamamlanma anlığını karşılaştırıp bir sonraki kutlama durumunu hesaplar.
 * - Yeni geri alma (`yeniGeriAlma === true`) anında geri alınan hedefin oluşturduğu sahte
 *   tamamlanma (ör. "işareti kaldır" isteğinin geri alınması) kutlamayı tetiklemez.
 * - Geri alma bildirimi açıkken başka zamanlarda gelen gerçek tamamlanmalar bastırılmaz.
 */
export function kutlamaAdimiHesapla(
  mevcut: KutlamaDurumu,
  oncekiAnlik: TamamlanmaAnligi | null,
  simdikiAnlik: TamamlanmaAnligi,
  iptalHedefId: string | null,
  yeniGeriAlma: boolean,
): KutlamaAdimiSonucu {
  const fark = tamamlanmaFarki(oncekiAnlik, simdikiAnlik)

  const yeniKartlar =
    yeniGeriAlma && iptalHedefId
      ? fark.yeniKartlar.filter((id) => id !== iptalHedefId)
      : fark.yeniKartlar
  const geriAlinanKartTamamlandi =
    yeniGeriAlma && iptalHedefId !== null && fark.yeniKartlar.includes(iptalHedefId)
  const gunTamamlandi = fark.gunTamamlandi && !geriAlinanKartTamamlandi

  if (yeniKartlar.length > 0 || gunTamamlandi) {
    return {
      durum: { kartlar: new Set(yeniKartlar), gun: gunTamamlandi },
      zamanlayici: 'baslat',
    }
  }

  if (mevcut === BOS_KUTLAMA || (mevcut.kartlar.size === 0 && !mevcut.gun)) {
    return { durum: mevcut, zamanlayici: 'koru' }
  }

  let degisti = false
  const kalan = new Set<string>()
  for (const id of mevcut.kartlar) {
    if (simdikiAnlik.tamamlananlar.has(id) && !(yeniGeriAlma && id === iptalHedefId)) {
      kalan.add(id)
    } else {
      degisti = true
    }
  }
  const gun = mevcut.gun && simdikiAnlik.gunTam
  if (gun !== mevcut.gun) degisti = true
  if (!degisti) return { durum: mevcut, zamanlayici: 'koru' }
  if (kalan.size === 0 && !gun) {
    return { durum: BOS_KUTLAMA, zamanlayici: 'temizle' }
  }
  return { durum: { kartlar: kalan, gun }, zamanlayici: 'koru' }
}

/**
 * Özet değiştikçe önceki ile karşılaştırır: yeni tamamlanan hedef ya da gün halkası varsa kısa süreli
 * kutlama durumu döner. İlk yüklemede ve gün dönümünde kutlama yapılmaz (bkz. `tamamlanmaFarki`).
 * İyimser bir işaret geri alındığında (`iptalHedefId` / `geriAlmaId`), sürmekte olan kutlama temizlenir.
 */
export function useKutlama(
  ozet: DurumOzeti,
  iptalHedefId: string | null = null,
  geriAlmaId: number | null = null,
): KutlamaDurumu {
  const onceki = useRef<TamamlanmaAnligi | null>(null)
  const sonGeriAlmaId = useRef<number | null>(null)
  const zamanlayici = useRef<number | undefined>(undefined)
  const durumRef = useRef<KutlamaDurumu>(BOS_KUTLAMA)
  const [durum, setDurum] = useState<KutlamaDurumu>(BOS_KUTLAMA)

  useEffect(() => {
    const simdiki = tamamlanmaAnligi(ozet)
    const yeniGeriAlma = geriAlmaId !== null && geriAlmaId !== sonGeriAlmaId.current
    sonGeriAlmaId.current = geriAlmaId

    const adim = kutlamaAdimiHesapla(
      durumRef.current,
      onceki.current,
      simdiki,
      iptalHedefId,
      yeniGeriAlma,
    )
    onceki.current = simdiki

    if (adim.zamanlayici === 'baslat') {
      window.clearTimeout(zamanlayici.current)
      durumRef.current = adim.durum
      setDurum(adim.durum)
      zamanlayici.current = window.setTimeout(() => {
        durumRef.current = BOS_KUTLAMA
        setDurum(BOS_KUTLAMA)
      }, KUTLAMA_SURESI_MS)
      return
    }

    if (adim.zamanlayici === 'temizle') {
      window.clearTimeout(zamanlayici.current)
    }

    if (adim.durum !== durumRef.current) {
      durumRef.current = adim.durum
      setDurum(adim.durum)
    }
  }, [ozet, iptalHedefId, geriAlmaId])

  useEffect(() => () => window.clearTimeout(zamanlayici.current), [])

  return durum
}
