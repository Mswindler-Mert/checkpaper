import type { Girdi, Gorev } from '@checkpaper/core'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { LivelyAyarlari } from '../lively.ts'
import { apiVerisiniGirdiyeCevir, gorevleriCevir } from './donustur.ts'
import { sonrakiBeklemeMs, YOKLAMA_ARALIGI_MS } from './geriCekilme.ts'
import {
  ANAHTAR_DESENI,
  arkaplanVerisiGetir,
  isaretGonder,
  uctanAdresiOlustur,
  type BaglantiHataNedeni,
  type IsaretGirdisi,
  type IsaretSonucu,
} from './istemci.ts'
import {
  iyimserIsaretleriUygula,
  onaylanmisIslemleriTemizle,
  type GeriAlmaHatasi,
  type IyimserIslem,
} from './iyimserIsaret.ts'
import { anahtardanOnek, onbellekOku, onbellekSil, onbellekYaz } from './onbellek.ts'
import { sonrakiYoklamaBeklemeMs } from './zamanlayici.ts'

const SAAT_SAPMASI_ESIGI_MS = 5 * 60_000
const GERI_ALMA_OTO_KAPAT_MS = 10_000

const BOS_ISLEMLER: readonly IyimserIslem[] = []
const BOS_HEDEF_KUMESI: ReadonlySet<string> = new Set<string>()
const BOS_GOREVLER: Gorev[] = []

export type GorunumDurumu =
  | 'anahtar_yok'
  | 'anahtar_gecersiz'
  | 'sunucu_yok'
  | 'yukleniyor'
  | 'tamam'
  | 'cevrimdisi'
  | 'yetkisiz'

export interface IsaretIstegi {
  hedefId: string
  hedefBaslik: string
  isaretler: IsaretGirdisi[]
}

interface AgSonucu {
  kimlik: string
  durum: 'tamam' | 'cevrimdisi' | 'yetkisiz'
  veri?: unknown
  alindi?: number
  sunucuZamani?: string
  baglantiHatasi?: BaglantiHataNedeni | null
  sonrakiDeneme?: number | null
}

export interface ArkaplanVerisi {
  durum: GorunumDurumu
  girdi: Girdi | null
  gorevler: Gorev[]
  /** Verinin sunucudan alındığı an (ms); yoksa `null`. */
  alindi: number | null
  /** Cihaz saati sunucu saatinden 5 dakikadan fazla farklıysa `true`. */
  saatSapmasi: boolean
  baglantiHatasi: BaglantiHataNedeni | null
  sonrakiDeneme: number | null
  yenileniyor: boolean
  bekleyenHedefler: ReadonlySet<string>
  geriAlmaHatasi: GeriAlmaHatasi | null
  geriAlmaHatasiniKapat: () => void
  simdiYenile: () => void
  isaretle: (istek: IsaretIstegi) => Promise<IsaretSonucu>
}

const VARSAYILAN_SUNUCU: string = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''

export function useArkaplanVerisi(ayarlar: LivelyAyarlari): ArkaplanVerisi {
  const anahtar = ayarlar.cihazAnahtari
  const uc = uctanAdresiOlustur(ayarlar.sunucuAdresi || VARSAYILAN_SUNUCU)
  const anahtarGecerli = ANAHTAR_DESENI.test(anahtar)
  const onek = anahtarGecerli ? anahtardanOnek(anahtar) : ''
  const kimlik = `${onek}|${uc ?? ''}`

  const [ag, setAg] = useState<AgSonucu | null>(null)
  const [yenilenmeDurumu, setYenilenmeDurumu] = useState<{
    kimlik: string
    aktif: boolean
  } | null>(null)
  const [iyimserDurum, setIyimserDurum] = useState<{
    kimlik: string
    islemler: IyimserIslem[]
  }>({ kimlik: '', islemler: [] })
  const [geriAlmaDurumu, setGeriAlmaDurumu] = useState<{
    kimlik: string
    hata: GeriAlmaHatasi
  } | null>(null)

  const onbellek = useMemo(() => (onek === '' ? null : onbellekOku(onek)), [onek])

  const bagliRef = useRef(true)
  const aktifKimlikRef = useRef(kimlik)
  const nesilRef = useRef(0)
  const islemSayaciRef = useRef(0)
  const gonderilenHedeflerRef = useRef(
    new Map<string, { id: number; soz: Promise<IsaretSonucu> }>(),
  )
  const geriAlmaZamanlayiciRef = useRef<number | null>(null)
  const yenileRef = useRef<(() => void) | null>(null)
  const simdiYenileRef = useRef<(() => void) | null>(null)
  const yetkisizDurdurRef = useRef<(() => void) | null>(null)
  const cevrimdisiBildirRef = useRef<(() => void) | null>(null)

  const geriAlmaZamanlayiciTemizle = useCallback(() => {
    if (geriAlmaZamanlayiciRef.current !== null) {
      window.clearTimeout(geriAlmaZamanlayiciRef.current)
      geriAlmaZamanlayiciRef.current = null
    }
  }, [])

  useEffect(() => {
    bagliRef.current = true
    return () => {
      bagliRef.current = false
      geriAlmaZamanlayiciTemizle()
    }
  }, [geriAlmaZamanlayiciTemizle])

  useEffect(() => {
    aktifKimlikRef.current = kimlik
    const gonderilenHedefler = gonderilenHedeflerRef.current
    return () => {
      gonderilenHedefler.clear()
      geriAlmaZamanlayiciTemizle()
      setIyimserDurum((onceki) =>
        onceki.kimlik === kimlik ? { kimlik: '', islemler: [] } : onceki,
      )
      setGeriAlmaDurumu((onceki) => (onceki?.kimlik === kimlik ? null : onceki))
    }
  }, [kimlik, geriAlmaZamanlayiciTemizle])

  useEffect(() => {
    if (!anahtarGecerli || uc === null) return

    let bitti = false
    let aktifDenetleyici: AbortController | null = null
    let zamanlayici: number | null = null
    let bekleyenYenile = false
    let sonraki: number | null = 0
    let ardisikHata = 0

    let oncekiVeri: unknown = onbellek?.veri
    let oncekiVeriJson: string | null = null
    if (oncekiVeri !== undefined) {
      try {
        oncekiVeriJson = JSON.stringify(oncekiVeri)
      } catch {
        oncekiVeriJson = null
      }
    }

    const zamanlayiciTemizle = () => {
      if (zamanlayici !== null) {
        window.clearTimeout(zamanlayici)
        zamanlayici = null
      }
    }

    const zamanlayiciKur = () => {
      zamanlayiciTemizle()
      if (bitti || aktifDenetleyici !== null || sonraki === null) return
      if (document.visibilityState === 'hidden') return
      const bekleme = sonrakiYoklamaBeklemeMs(Date.now(), sonraki)
      if (bekleme === 0) {
        void tik()
        return
      }
      zamanlayici = window.setTimeout(() => {
        zamanlayici = null
        void tik()
      }, bekleme)
    }

    const tik = async () => {
      if (bitti || aktifDenetleyici !== null) return
      if (sonraki !== null && Date.now() < sonraki) {
        zamanlayiciKur()
        return
      }

      zamanlayiciTemizle()
      const denetleyici = new AbortController()
      aktifDenetleyici = denetleyici
      nesilRef.current += 1
      const istekNesli = nesilRef.current
      setYenilenmeDurumu({ kimlik, aktif: true })

      const sonuc = await arkaplanVerisiGetir(uc, anahtar, fetch, {
        signal: denetleyici.signal,
      })

      if (bitti || aktifDenetleyici !== denetleyici) return
      aktifDenetleyici = null
      setYenilenmeDurumu({ kimlik, aktif: false })

      if (sonuc.tur === 'tamam') {
        const { veri, sunucuZamani } = sonuc.yanit

        let gecerliVeri = true
        try {
          apiVerisiniGirdiyeCevir(veri)
        } catch {
          gecerliVeri = false
        }

        if (!gecerliVeri) {
          ardisikHata += 1
          sonraki = Date.now() + sonrakiBeklemeMs(ardisikHata)
          setAg((onceki) => ({
            ...(onceki?.kimlik === kimlik ? onceki : {}),
            kimlik,
            durum: 'cevrimdisi',
            baglantiHatasi: 'sunucu',
            sonrakiDeneme: sonraki,
          }))
        } else {
          ardisikHata = 0
          const alindi = Date.now()
          sonraki = alindi + YOKLAMA_ARALIGI_MS

          let yeniJson: string | null = null
          try {
            yeniJson = JSON.stringify(veri)
          } catch {
            yeniJson = null
          }
          const saklananVeri =
            yeniJson !== null && yeniJson === oncekiVeriJson && oncekiVeri !== undefined
              ? oncekiVeri
              : veri
          if (yeniJson !== null) {
            oncekiVeriJson = yeniJson
            oncekiVeri = saklananVeri
          }

          onbellekYaz(onek, { alindi, sunucuZamani, veri: saklananVeri })
          setAg({
            kimlik,
            durum: 'tamam',
            veri: saklananVeri,
            alindi,
            sunucuZamani,
            baglantiHatasi: null,
            sonrakiDeneme: null,
          })
          setIyimserDurum((onceki) => {
            if (onceki.kimlik !== kimlik || onceki.islemler.length === 0) return onceki
            const kalan = onaylanmisIslemleriTemizle(onceki.islemler, istekNesli)
            return kalan === onceki.islemler ? onceki : { kimlik, islemler: kalan }
          })
        }
      } else if (sonuc.tur === 'yetkisiz') {
        // İptal edilen cihaz eski veriyi göstermeye devam etmemeli.
        bitti = true
        bekleyenYenile = false
        zamanlayiciTemizle()
        onbellekSil(onek)
        setAg({ kimlik, durum: 'yetkisiz', baglantiHatasi: null, sonrakiDeneme: null })
        return
      } else {
        const tarayiciCevrimdisi =
          sonuc.neden === 'cevrimdisi' &&
          typeof navigator !== 'undefined' &&
          navigator.onLine === false
        if (tarayiciCevrimdisi) {
          sonraki = null
        } else {
          ardisikHata += 1
          sonraki = Date.now() + sonrakiBeklemeMs(ardisikHata)
        }
        setAg((onceki) => ({
          ...(onceki?.kimlik === kimlik ? onceki : {}),
          kimlik,
          durum: 'cevrimdisi',
          baglantiHatasi: sonuc.neden,
          sonrakiDeneme: sonraki,
        }))
      }

      if (bekleyenYenile && !bitti) {
        bekleyenYenile = false
        sonraki = 0
        void tik()
        return
      }

      zamanlayiciKur()
    }

    yenileRef.current = () => {
      if (bitti) return
      if (aktifDenetleyici !== null) {
        bekleyenYenile = true
        return
      }
      sonraki = 0
      void tik()
    }

    simdiYenileRef.current = () => {
      if (bitti) return
      ardisikHata = 0
      if (aktifDenetleyici !== null) {
        bekleyenYenile = true
        return
      }
      sonraki = 0
      void tik()
    }

    yetkisizDurdurRef.current = () => {
      bitti = true
      bekleyenYenile = false
      zamanlayiciTemizle()
      if (aktifDenetleyici !== null) {
        const d = aktifDenetleyici
        aktifDenetleyici = null
        d.abort('yetkisiz')
        setYenilenmeDurumu({ kimlik, aktif: false })
      }
    }

    cevrimdisiBildirRef.current = () => {
      if (bitti) return
      const tarayiciCevrimdisi = typeof navigator !== 'undefined' && navigator.onLine === false
      if (tarayiciCevrimdisi) {
        sonraki = null
        zamanlayiciTemizle()
      } else {
        ardisikHata += 1
        sonraki = Date.now() + sonrakiBeklemeMs(ardisikHata)
        zamanlayiciKur()
      }
      setAg((onceki) => ({
        ...(onceki?.kimlik === kimlik ? onceki : {}),
        kimlik,
        durum: 'cevrimdisi',
        baglantiHatasi: 'cevrimdisi',
        sonrakiDeneme: sonraki,
      }))
    }

    const devamKontrol = () => {
      if (bitti) return
      if (document.visibilityState === 'hidden') {
        zamanlayiciTemizle()
        return
      }
      if (sonraki === null && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        ardisikHata = 0
        sonraki = 0
      }
      zamanlayiciKur()
    }

    const cevrimiciOldu = () => {
      if (bitti) return
      ardisikHata = 0
      sonraki = 0
      if (aktifDenetleyici !== null) {
        bekleyenYenile = true
        return
      }
      zamanlayiciKur()
    }

    const cevrimdisiOldu = () => {
      if (bitti) return
      bekleyenYenile = false
      sonraki = null
      zamanlayiciTemizle()
      if (aktifDenetleyici !== null) {
        const d = aktifDenetleyici
        aktifDenetleyici = null
        d.abort('cevrimdisi')
        setYenilenmeDurumu({ kimlik, aktif: false })
      }
      setAg((onceki) => ({
        ...(onceki?.kimlik === kimlik ? onceki : {}),
        kimlik,
        durum: 'cevrimdisi',
        baglantiHatasi: 'cevrimdisi',
        sonrakiDeneme: null,
      }))
    }

    document.addEventListener('visibilitychange', devamKontrol)
    window.addEventListener('focus', devamKontrol)
    window.addEventListener('online', cevrimiciOldu)
    window.addEventListener('offline', cevrimdisiOldu)
    void tik()

    return () => {
      bitti = true
      yenileRef.current = null
      simdiYenileRef.current = null
      yetkisizDurdurRef.current = null
      cevrimdisiBildirRef.current = null
      zamanlayiciTemizle()
      if (aktifDenetleyici !== null) {
        aktifDenetleyici.abort('temizlik')
        aktifDenetleyici = null
      }
      document.removeEventListener('visibilitychange', devamKontrol)
      window.removeEventListener('focus', devamKontrol)
      window.removeEventListener('online', cevrimiciOldu)
      window.removeEventListener('offline', cevrimdisiOldu)
    }
  }, [anahtar, anahtarGecerli, uc, onek, kimlik, onbellek])

  const aktif = ag?.kimlik === kimlik ? ag : null
  // İptal edilen anahtarın eski verisi de güncelleme zamanı da gösterilmez.
  const yedek = aktif?.durum === 'yetkisiz' ? null : onbellek
  const ham = aktif?.durum === 'yetkisiz' ? undefined : (aktif?.veri ?? yedek?.veri)
  const alindi = aktif?.alindi ?? yedek?.alindi ?? null
  const sunucuZamani = aktif?.sunucuZamani ?? yedek?.sunucuZamani ?? null

  const iyimserIslemler = iyimserDurum.kimlik === kimlik ? iyimserDurum.islemler : BOS_ISLEMLER

  const bekleyenHedefler = useMemo<ReadonlySet<string>>(() => {
    if (iyimserIslemler.length === 0) return BOS_HEDEF_KUMESI
    const kume = new Set<string>()
    for (const islem of iyimserIslemler) {
      if (islem.durum === 'gonderiliyor') {
        kume.add(islem.hedefId)
      }
    }
    return kume.size === 0 ? BOS_HEDEF_KUMESI : kume
  }, [iyimserIslemler])

  const hamGirdi = useMemo(() => {
    if (ham === undefined) return null
    try {
      return apiVerisiniGirdiyeCevir(ham)
    } catch {
      return null
    }
  }, [ham])

  const girdi = useMemo(
    () => (hamGirdi ? iyimserIsaretleriUygula(hamGirdi, iyimserIslemler) : null),
    [hamGirdi, iyimserIslemler],
  )

  const gorevler = useMemo<Gorev[]>(
    () => (ham === undefined ? BOS_GOREVLER : gorevleriCevir(ham)),
    [ham],
  )

  let durum: GorunumDurumu
  if (anahtar === '') durum = 'anahtar_yok'
  else if (!anahtarGecerli) durum = 'anahtar_gecersiz'
  else if (uc === null) durum = 'sunucu_yok'
  else if (aktif?.durum === 'yetkisiz') durum = 'yetkisiz'
  else if (aktif?.durum === 'tamam' && girdi) durum = 'tamam'
  else if (aktif?.durum === 'cevrimdisi' || (aktif?.durum === 'tamam' && !girdi)) {
    durum = 'cevrimdisi'
  } else durum = 'yukleniyor'

  const baglantiHatasi: BaglantiHataNedeni | null =
    durum !== 'cevrimdisi'
      ? null
      : aktif?.durum === 'cevrimdisi'
        ? (aktif.baglantiHatasi ?? 'ag')
        : 'sunucu'

  const sonrakiDeneme: number | null =
    durum === 'cevrimdisi' && aktif?.durum === 'cevrimdisi' ? (aktif.sonrakiDeneme ?? null) : null

  const yenileniyor =
    anahtarGecerli &&
    uc !== null &&
    durum !== 'yetkisiz' &&
    yenilenmeDurumu?.kimlik === kimlik &&
    yenilenmeDurumu.aktif

  const geriAlmaHatasi = geriAlmaDurumu?.kimlik === kimlik ? geriAlmaDurumu.hata : null

  const saatSapmasi =
    durum === 'tamam' &&
    alindi !== null &&
    sunucuZamani !== null &&
    Math.abs(Date.parse(sunucuZamani) - alindi) > SAAT_SAPMASI_ESIGI_MS

  const geriAlmaHatasiniKapat = useCallback(() => {
    geriAlmaZamanlayiciTemizle()
    setGeriAlmaDurumu(null)
  }, [geriAlmaZamanlayiciTemizle])

  const simdiYenile = useCallback(() => {
    simdiYenileRef.current?.()
  }, [])

  const isaretle = useCallback(
    (istek: IsaretIstegi): Promise<IsaretSonucu> => {
      if (!anahtarGecerli || uc === null) return Promise.resolve('hata')

      const mevcut = gonderilenHedeflerRef.current.get(istek.hedefId)
      if (mevcut) return mevcut.soz

      const istekKimligi = kimlik
      islemSayaciRef.current += 1
      const id = islemSayaciRef.current

      const yeniIslem: IyimserIslem = {
        id,
        hedefId: istek.hedefId,
        hedefBaslik: istek.hedefBaslik,
        isaretler: istek.isaretler,
        durum: 'gonderiliyor',
        onayNesli: null,
      }

      setIyimserDurum((onceki) => ({
        kimlik: istekKimligi,
        islemler: [...(onceki.kimlik === istekKimligi ? onceki.islemler : []), yeniIslem],
      }))

      setGeriAlmaDurumu((onceki) => {
        if (onceki?.kimlik === istekKimligi && onceki.hata.hedefId === istek.hedefId) {
          geriAlmaZamanlayiciTemizle()
          return null
        }
        return onceki
      })

      const soz = (async (): Promise<IsaretSonucu> => {
        const sonuc = await isaretGonder(uc, anahtar, istek.isaretler)

        if (gonderilenHedeflerRef.current.get(istek.hedefId)?.id === id) {
          gonderilenHedeflerRef.current.delete(istek.hedefId)
        }

        if (!bagliRef.current || aktifKimlikRef.current !== istekKimligi) {
          return sonuc
        }

        if (sonuc === 'tamam') {
          const onayNesli = nesilRef.current
          setIyimserDurum((onceki) => {
            if (onceki.kimlik !== istekKimligi) return onceki
            return {
              kimlik: istekKimligi,
              islemler: onceki.islemler.map((islem) =>
                islem.id === id ? { ...islem, durum: 'onaylandi', onayNesli } : islem,
              ),
            }
          })
          yenileRef.current?.()
          return 'tamam'
        }

        setIyimserDurum((onceki) => {
          if (onceki.kimlik !== istekKimligi) return onceki
          return {
            kimlik: istekKimligi,
            islemler: onceki.islemler.filter((islem) => islem.id !== id),
          }
        })

        geriAlmaZamanlayiciTemizle()
        setGeriAlmaDurumu({
          kimlik: istekKimligi,
          hata: {
            id,
            hedefId: istek.hedefId,
            hedefBaslik: istek.hedefBaslik,
            neden: sonuc,
            isaretler: istek.isaretler,
          },
        })
        geriAlmaZamanlayiciRef.current = window.setTimeout(() => {
          geriAlmaZamanlayiciRef.current = null
          setGeriAlmaDurumu((onceki) =>
            onceki?.kimlik === istekKimligi && onceki.hata.id === id ? null : onceki,
          )
        }, GERI_ALMA_OTO_KAPAT_MS)

        if (sonuc === 'yetkisiz') {
          yetkisizDurdurRef.current?.()
          onbellekSil(onek)
          setAg({
            kimlik: istekKimligi,
            durum: 'yetkisiz',
            baglantiHatasi: null,
            sonrakiDeneme: null,
          })
        } else if (sonuc === 'cevrimdisi') {
          cevrimdisiBildirRef.current?.()
        }

        return sonuc
      })()

      gonderilenHedeflerRef.current.set(istek.hedefId, { id, soz })
      return soz
    },
    [anahtar, anahtarGecerli, uc, onek, kimlik, geriAlmaZamanlayiciTemizle],
  )

  return {
    durum,
    girdi: durum === 'yetkisiz' ? null : girdi,
    gorevler: durum === 'yetkisiz' ? BOS_GOREVLER : gorevler,
    alindi,
    saatSapmasi,
    baglantiHatasi,
    sonrakiDeneme,
    yenileniyor,
    bekleyenHedefler,
    geriAlmaHatasi,
    geriAlmaHatasiniKapat,
    simdiYenile,
    isaretle,
  }
}
