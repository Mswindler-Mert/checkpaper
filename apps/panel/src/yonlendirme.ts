import { useEffect, useState } from 'react'

/** Menüdeki dört ekran ve dişlideki ayarlar. */
export type SayfaYolu = 'bugun' | 'plan' | 'hedefler' | 'gecmis' | 'ayarlar'

/** Ekranın içindeki görünümler; ilki varsayılandır. */
export const GORUNUMLER = {
  bugun: [],
  plan: ['hafta', 'dersler'],
  hedefler: [],
  gecmis: ['gunler', 'analiz', 'ozet'],
  ayarlar: ['genel', 'cihazlar'],
} as const satisfies Record<SayfaYolu, readonly string[]>

export type Gorunum = (typeof GORUNUMLER)[SayfaYolu][number]

export interface Konum {
  sayfa: SayfaYolu
  gorunum: Gorunum | null
}

/** Dokuz sekmeli eski menünün adresleri (yer imleri bozulmasın). */
const ESKI_YOLLAR: Readonly<Record<string, string>> = {
  gorevler: 'plan/hafta',
  dersler: 'plan/dersler',
  analiz: 'gecmis/analiz',
  ozet: 'gecmis/ozet',
  cihazlar: 'ayarlar/cihazlar',
}

export function hashKonumunuCoz(hash: string): Konum {
  const temiz = hash.replace(/^#\/?/, '').trim().toLowerCase()
  const [ilk = '', ikinci = ''] = (ESKI_YOLLAR[temiz.split('/')[0] ?? ''] ?? temiz).split('/')
  if (!Object.hasOwn(GORUNUMLER, ilk)) return { sayfa: 'bugun', gorunum: null }
  const sayfa = ilk as SayfaYolu
  const gorunumler: readonly Gorunum[] = GORUNUMLER[sayfa]
  return { sayfa, gorunum: gorunumler.find((g) => g === ikinci) ?? gorunumler[0] ?? null }
}

export function hashDegeri(sayfa: SayfaYolu, gorunum: Gorunum | null = null): string {
  return gorunum === null || gorunum === GORUNUMLER[sayfa][0]
    ? `#/${sayfa}`
    : `#/${sayfa}/${gorunum}`
}

/** Bağımlılıksız hash yönlendirmesi: `#/bugun`, `#/plan/dersler`, `#/gecmis/analiz`… */
export function useKonum(): Konum {
  const [konum, setKonum] = useState<Konum>(() => hashKonumunuCoz(window.location.hash))

  useEffect(() => {
    const dinle = () => {
      setKonum(hashKonumunuCoz(window.location.hash))
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', dinle)
    return () => window.removeEventListener('hashchange', dinle)
  }, [])

  return konum
}
