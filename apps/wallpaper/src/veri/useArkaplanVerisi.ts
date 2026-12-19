import type { Girdi } from '@checkpaper/core'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { LivelyAyarlari } from '../lively.ts'
import { apiVerisiniGirdiyeCevir } from './donustur.ts'
import { sonrakiBeklemeMs, YOKLAMA_ARALIGI_MS } from './geriCekilme.ts'
import {
  ANAHTAR_DESENI,
  arkaplanVerisiGetir,
  isaretGonder,
  uctanAdresiOlustur,
  type IsaretGirdisi,
  type IsaretSonucu,
} from './istemci.ts'
import { anahtardanOnek, onbellekOku, onbellekSil, onbellekYaz } from './onbellek.ts'

/** Lively duraklatılınca zamanlayıcılar donar; devam edince en geç bu aralıkta "vakti geldi mi" bakılır. */
const KONTROL_ARALIGI_MS = 15_000
const SAAT_SAPMASI_ESIGI_MS = 5 * 60_000

export type GorunumDurumu =
  | 'anahtar_yok'
  | 'anahtar_gecersiz'
  | 'sunucu_yok'
  | 'yukleniyor'
  | 'tamam'
  | 'cevrimdisi'
  | 'yetkisiz'

interface AgSonucu {
  kimlik: string
  durum: 'tamam' | 'cevrimdisi' | 'yetkisiz'
  veri?: unknown
  alindi?: number
  sunucuZamani?: string
}

export interface ArkaplanVerisi {
  durum: GorunumDurumu
  girdi: Girdi | null
  /** Verinin sunucudan alındığı an (ms); yoksa `null`. */
  alindi: number | null
  /** Cihaz saati sunucu saatinden 5 dakikadan fazla farklıysa `true`. */
  saatSapmasi: boolean
  isaretle: (isaretler: IsaretGirdisi[]) => Promise<IsaretSonucu>
}

const VARSAYILAN_SUNUCU: string = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''

export function useArkaplanVerisi(ayarlar: LivelyAyarlari): ArkaplanVerisi {
  const anahtar = ayarlar.cihazAnahtari
  const uc = uctanAdresiOlustur(ayarlar.sunucuAdresi || VARSAYILAN_SUNUCU)
  const anahtarGecerli = ANAHTAR_DESENI.test(anahtar)
  const onek = anahtarGecerli ? anahtardanOnek(anahtar) : ''
  const kimlik = `${onek}|${uc ?? ''}`

  const [ag, setAg] = useState<AgSonucu | null>(null)
  const onbellek = useMemo(() => (onek === '' ? null : onbellekOku(onek)), [onek])
  const yenileRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (!anahtarGecerli || uc === null) return

    let bitti = false
    let calisiyor = false
    let bekleyenYenile = false
    let sonraki = 0
    let ardisikHata = 0

    const tik = async () => {
      if (bitti || calisiyor || Date.now() < sonraki) return
      calisiyor = true
      const sonuc = await arkaplanVerisiGetir(uc, anahtar)
      calisiyor = false
      if (bitti) return

      if (sonuc.tur === 'tamam') {
        ardisikHata = 0
        const alindi = Date.now()
        sonraki = alindi + YOKLAMA_ARALIGI_MS
        const { veri, sunucuZamani } = sonuc.yanit
        onbellekYaz(onek, { alindi, sunucuZamani, veri })
        setAg({ kimlik, durum: 'tamam', veri, alindi, sunucuZamani })
      } else if (sonuc.tur === 'yetkisiz') {
        // İptal edilen cihaz eski veriyi göstermeye devam etmemeli.
        bitti = true
        onbellekSil(onek)
        setAg({ kimlik, durum: 'yetkisiz' })
      } else {
        ardisikHata += 1
        sonraki = Date.now() + sonrakiBeklemeMs(ardisikHata)
        setAg((onceki) => ({
          ...(onceki?.kimlik === kimlik ? onceki : {}),
          kimlik,
          durum: 'cevrimdisi',
        }))
      }

      if (bekleyenYenile && !bitti) {
        bekleyenYenile = false
        sonraki = 0
        void tik()
      }
    }

    yenileRef.current = () => {
      if (calisiyor) {
        bekleyenYenile = true
        return
      }
      sonraki = 0
      void tik()
    }

    const zamanlayici = window.setInterval(() => void tik(), KONTROL_ARALIGI_MS)
    const gorunurluk = () => {
      if (document.visibilityState === 'visible') void tik()
    }
    document.addEventListener('visibilitychange', gorunurluk)
    void tik()

    return () => {
      bitti = true
      yenileRef.current = null
      window.clearInterval(zamanlayici)
      document.removeEventListener('visibilitychange', gorunurluk)
    }
  }, [anahtar, anahtarGecerli, uc, onek, kimlik])

  const aktif = ag?.kimlik === kimlik ? ag : null
  const ham = aktif?.durum === 'yetkisiz' ? undefined : (aktif?.veri ?? onbellek?.veri)
  const alindi = aktif?.alindi ?? onbellek?.alindi ?? null
  const sunucuZamani = aktif?.sunucuZamani ?? onbellek?.sunucuZamani ?? null

  const girdi = useMemo(() => {
    if (ham === undefined) return null
    try {
      return apiVerisiniGirdiyeCevir(ham)
    } catch {
      return null
    }
  }, [ham])

  let durum: GorunumDurumu
  if (anahtar === '') durum = 'anahtar_yok'
  else if (!anahtarGecerli) durum = 'anahtar_gecersiz'
  else if (uc === null) durum = 'sunucu_yok'
  else if (aktif?.durum === 'yetkisiz') durum = 'yetkisiz'
  else if (aktif?.durum === 'tamam' && girdi) durum = 'tamam'
  else if (aktif?.durum === 'cevrimdisi' || (aktif?.durum === 'tamam' && !girdi)) {
    durum = 'cevrimdisi'
  } else durum = 'yukleniyor'

  const saatSapmasi =
    durum === 'tamam' &&
    alindi !== null &&
    sunucuZamani !== null &&
    Math.abs(Date.parse(sunucuZamani) - alindi) > SAAT_SAPMASI_ESIGI_MS

  const isaretle = useCallback(
    async (isaretler: IsaretGirdisi[]): Promise<IsaretSonucu> => {
      if (!anahtarGecerli || uc === null) return 'hata'
      const sonuc = await isaretGonder(uc, anahtar, isaretler)
      if (sonuc === 'tamam') yenileRef.current?.()
      return sonuc
    },
    [anahtar, anahtarGecerli, uc],
  )

  return { durum, girdi: durum === 'yetkisiz' ? null : girdi, alindi, saatSapmasi, isaretle }
}
