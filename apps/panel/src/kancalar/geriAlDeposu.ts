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
  /** Bekletilen işin örttüğü görev. */
  ortu?: { id: string; durum: OrtuDurumu }
}

export interface GeriAlDurumu {
  acik: { no: number; metin: string } | null
  ortu: ReadonlyMap<string, OrtuDurumu>
}

export function geriAlDeposuYap(
  zamanla: (is: () => void, ms: number) => unknown = setTimeout,
  iptal: (no: never) => void = clearTimeout,
) {
  let durum: GeriAlDurumu = { acik: null, ortu: new Map() }
  let bekleyen: GeriAlinabilir | null = null
  let zamanlayici: unknown = null
  let sayac = 0
  const dinleyiciler = new Set<() => void>()

  function yaz(yeni: Partial<GeriAlDurumu>) {
    durum = { ...durum, ...yeni }
    for (const d of dinleyiciler) d()
  }

  function ortuKaldir(id: string) {
    const ortu = new Map(durum.ortu)
    ortu.delete(id)
    yaz({ ortu })
  }

  function kapat(): GeriAlinabilir | null {
    const is = bekleyen
    bekleyen = null
    if (zamanlayici !== null) iptal(zamanlayici as never)
    zamanlayici = null
    if (is) yaz({ acik: null })
    return is
  }

  /** Süre doldu, yeni bir iş geldi ya da sayfa arkaya alındı. */
  function bitir() {
    const is = kapat()
    if (!is) return
    const ortu = is.ortu
    const sonra = () => ortu && ortuKaldir(ortu.id)
    if (is.kesinlestir) is.kesinlestir().then(sonra, sonra)
    else sonra()
  }

  return {
    dinle(d: () => void) {
      dinleyiciler.add(d)
      return () => void dinleyiciler.delete(d)
    },
    oku: () => durum,
    goster(is: GeriAlinabilir) {
      bitir()
      bekleyen = is
      sayac += 1
      const ortu = new Map(durum.ortu)
      if (is.ortu) ortu.set(is.ortu.id, is.ortu.durum)
      yaz({ acik: { no: sayac, metin: is.metin }, ortu })
      zamanlayici = zamanla(bitir, GERI_AL_MS)
    },
    geriAl() {
      const is = kapat()
      if (!is) return
      if (is.ortu) ortuKaldir(is.ortu.id)
      is.geriAl()
    },
    bitir,
  }
}

export const geriAlDeposu = geriAlDeposuYap()
