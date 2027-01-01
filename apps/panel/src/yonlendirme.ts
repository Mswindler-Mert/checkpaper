import { useEffect, useState } from 'react'

export type SayfaYolu =
  | 'bugun'
  | 'gorevler'
  | 'dersler'
  | 'hedefler'
  | 'gecmis'
  | 'analiz'
  | 'ozet'
  | 'cihazlar'
  | 'ayarlar'

const GECERLI_YOLLAR = new Set<SayfaYolu>([
  'bugun',
  'gorevler',
  'dersler',
  'hedefler',
  'gecmis',
  'analiz',
  'ozet',
  'cihazlar',
  'ayarlar',
])

export function hashYolunuCoz(hash: string): SayfaYolu {
  const temiz = hash.replace(/^#\/?/, '').split('/')[0]?.trim().toLowerCase() ?? ''
  return GECERLI_YOLLAR.has(temiz as SayfaYolu) ? (temiz as SayfaYolu) : 'bugun'
}

export function sayfaHashDegeri(yol: SayfaYolu): string {
  return `#/${yol}`
}

/** Bağımlılıksız hash router kancası (`#/bugun`, `#/hedefler`, `#/gecmis`, `#/cihazlar`, `#/ayarlar`). */
export function useSayfaYolu(): [SayfaYolu, (yeniYol: SayfaYolu) => void] {
  const [yol, setYol] = useState<SayfaYolu>(() => hashYolunuCoz(window.location.hash))

  useEffect(() => {
    const dinle = () => setYol(hashYolunuCoz(window.location.hash))
    window.addEventListener('hashchange', dinle)
    return () => window.removeEventListener('hashchange', dinle)
  }, [])

  function git(yeniYol: SayfaYolu) {
    const hedefHash = sayfaHashDegeri(yeniYol)
    if (window.location.hash !== hedefHash) {
      window.location.hash = hedefHash
    } else {
      setYol(yeniYol)
    }
  }

  return [yol, git]
}
