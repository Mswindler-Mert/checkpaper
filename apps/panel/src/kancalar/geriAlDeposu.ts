/**
 * "Geri al" çubuğunun durumu. İki tür iş vardır: hemen yazılıp geri alınınca tersi yazılanlar ve
 * 5 saniye bekletilip sonra yazılanlar (silme, tekrarlı görevi bitirme). Bekletilen iş sırasında
 * görev ekranda `ortu` ile gizli ya da bitmiş görünür. Sayfa arkaya alınırsa bekleyen iş hemen yazılır.
 */
export const GERI_AL_MS = 5_000

/** Bekletilen işin ekrandaki sonucu: görev gizlenir ya da verilen anda bitmiş görünür. */
export type OrtuDurumu = 'silindi' | { bittiMs: number }

export interface GeriAlinabilir {
  metin: string
  geriAl: () => void
  /** Yalnız bekletilen işlerde: süre dolunca asıl yazma. */
  kesinlestir?: () => Promise<unknown>
  /** Bekletilen yazma başarısız olursa çubukta gösterilecek kısa hata metni. */
  hataMetni?: string
  /** Bekletilen işin örttüğü görev. */
  ortu?: { id: string; durum: OrtuDurumu }
}

export interface GeriAlDurumu {
  acik: { no: number; metin: string } | null
  ortu: ReadonlyMap<string, OrtuDurumu>
  hata: { no: number; metin: string } | null
}

interface BekleyenIs {
  no: number
  is: GeriAlinabilir
}

export function geriAlDeposuYap(
  zamanla: (is: () => void, ms: number) => unknown = setTimeout,
  iptal: (no: never) => void = clearTimeout,
) {
  let durum: GeriAlDurumu = { acik: null, ortu: new Map(), hata: null }
  let bekleyen: BekleyenIs | null = null
  let zamanlayici: unknown = null
  let sayac = 0
  let donem = 0
  const ortuSahipleri = new Map<string, number>()
  const surenler = new Set<Promise<void>>()
  const dinleyiciler = new Set<() => void>()

  function yaz(yeni: Partial<GeriAlDurumu>) {
    durum = { ...durum, ...yeni }
    for (const d of dinleyiciler) d()
  }

  function ortuKaldir(id: string, sahipNo: number) {
    if (ortuSahipleri.get(id) !== sahipNo) return
    ortuSahipleri.delete(id)
    const ortu = new Map(durum.ortu)
    ortu.delete(id)
    yaz({ ortu })
  }

  function kapat(): BekleyenIs | null {
    const kayit = bekleyen
    bekleyen = null
    if (zamanlayici !== null) iptal(zamanlayici as never)
    zamanlayici = null
    if (kayit) yaz({ acik: null })
    return kayit
  }

  /** Süre doldu, yeni bir iş geldi, sayfa arkaya alındı ya da kullanıcı çıkıyor. */
  function bitir(): Promise<void> {
    const kayit = kapat()
    if (kayit) {
      const { no, is } = kayit
      const isDonemi = donem
      const ortu = is.ortu
      if (is.kesinlestir) {
        const yazma = is.kesinlestir().then(
          () => {
            if (isDonemi !== donem) return
            if (ortu) ortuKaldir(ortu.id, no)
          },
          () => {
            if (isDonemi !== donem) return
            if (ortu) ortuKaldir(ortu.id, no)
            sayac += 1
            yaz({ hata: { no: sayac, metin: is.hataMetni ?? `${is.metin} kaydedilemedi` } })
          },
        )
        surenler.add(yazma)
        void yazma.finally(() => surenler.delete(yazma))
      } else if (ortu) {
        ortuKaldir(ortu.id, no)
      }
    }
    if (surenler.size === 0) return Promise.resolve()
    return Promise.all(surenler).then(() => undefined)
  }

  return {
    dinle(d: () => void) {
      dinleyiciler.add(d)
      return () => void dinleyiciler.delete(d)
    },
    oku: () => durum,
    goster(is: GeriAlinabilir) {
      // Bekleyen bitirme varken aynı görev silinirse bitirme sunucuya gitmeden iptal edilir.
      if (
        is.ortu?.durum === 'silindi' &&
        bekleyen?.is.ortu &&
        bekleyen.is.ortu.id === is.ortu.id &&
        bekleyen.is.ortu.durum !== 'silindi'
      ) {
        bekleyen = null
        if (zamanlayici !== null) iptal(zamanlayici as never)
        zamanlayici = null
      } else {
        void bitir()
      }
      sayac += 1
      const no = sayac
      bekleyen = { no, is }
      const ortu = new Map(durum.ortu)
      if (is.ortu) {
        ortu.set(is.ortu.id, is.ortu.durum)
        ortuSahipleri.set(is.ortu.id, no)
      }
      yaz({ acik: { no, metin: is.metin }, ortu })
      zamanlayici = zamanla(() => {
        void bitir()
      }, GERI_AL_MS)
    },
    geriAl() {
      const kayit = kapat()
      if (!kayit) return
      if (kayit.is.ortu) ortuKaldir(kayit.is.ortu.id, kayit.no)
      kayit.is.geriAl()
    },
    /** Verilen görevin bekleyen bitirme işi varsa yazmadan iptal eder ve `true` döndürür. */
    bekleyenBitirmeyiIptalEt(id: string): boolean {
      if (
        !bekleyen?.is.ortu ||
        bekleyen.is.ortu.id !== id ||
        bekleyen.is.ortu.durum === 'silindi'
      ) {
        return false
      }
      const kayit = kapat()
      if (kayit?.is.ortu) ortuKaldir(kayit.is.ortu.id, kayit.no)
      return true
    },
    hatayiKapat() {
      if (durum.hata !== null) yaz({ hata: null })
    },
    /** Kullanıcı kapanınca ya da değişince bekleyen işi yazmadan her şeyi temizler. */
    sifirla() {
      donem += 1
      bekleyen = null
      if (zamanlayici !== null) iptal(zamanlayici as never)
      zamanlayici = null
      ortuSahipleri.clear()
      surenler.clear()
      if (durum.acik !== null || durum.ortu.size > 0 || durum.hata !== null) {
        yaz({ acik: null, ortu: new Map(), hata: null })
      }
    },
    bitir,
  }
}

export const geriAlDeposu = geriAlDeposuYap()
