import type { GunAnahtari } from './gun.ts'
import type { HamHalka } from './halka.ts'
import type { Halka } from './tipler.ts'

export const KALKAN_KAZANMA_TAM_SAYISI = 7
export const EN_COK_KALKAN_HAKKI = 2

export interface ZincirSonucu {
  uzunluk: number
  hak: number
  blok: number
  kalkanGunleri: GunAnahtari[]
  sonKalkanGunu: GunAnahtari | null
  bugunDahil: boolean
  gunDurumlari: Map<GunAnahtari, Halka>
}

/**
 * Kronolojik halka dizisinden günlük zinciri ve otomatik gümüş kalkan kullanımını hesaplar.
 *
 * Kurallar:
 * - `'notr'` günler atlanır; ne 7'lik tam bloğunu sıfırlar ne de önceki halkalı gün bağını koparır (K7).
 * - `bugunGunu` halkasız (`'yok'`) ise gün hâlâ sürdüğü için zinciri kırmaz ve kalkan harcamaz (K9).
 * - Önceki (nötr olmayan) gün halkalıysa ve `hak >= 1` ise boş gün otomatik `'kalkan'` olur;
 *   elde hak oldukça art arda boş günler de kapanır.
 * - Zincir kırıldığında elde kalan `hak` korunur (K8); kırık durumdayken gelen boş günler kalkan harcamaz.
 * - Kesintisiz her 7 `'tam'` halka +1 kalkan kazandırır (`hak <= 2`); `'bronz'` ve `'kalkan'` bloğu sıfırlar.
 */
export function zincirHesapla(
  halkalar: Iterable<readonly [GunAnahtari, HamHalka]>,
  bugunGunu: GunAnahtari,
  baslangicHak: number = 0,
): ZincirSonucu {
  let hak = Math.max(0, Math.min(EN_COK_KALKAN_HAKKI, Math.trunc(baslangicHak)))
  let blok = 0
  let uzunluk = 0
  let oncekiHalkali = false
  let bugunDahil = false
  const kalkanGunleri: GunAnahtari[] = []
  const gunDurumlari = new Map<GunAnahtari, Halka>()

  for (const [gun, hamHalka] of halkalar) {
    if (hamHalka === 'notr') {
      gunDurumlari.set(gun, 'notr')
      continue
    }

    if (gun === bugunGunu && hamHalka === 'yok') {
      gunDurumlari.set(gun, 'yok')
      continue
    }

    let halka: Halka = hamHalka
    if (hamHalka === 'yok') {
      if (hak >= 1 && oncekiHalkali) {
        halka = 'kalkan'
        hak -= 1
        kalkanGunleri.push(gun)
      } else {
        gunDurumlari.set(gun, 'yok')
        uzunluk = 0
        blok = 0
        oncekiHalkali = false
        continue
      }
    }

    gunDurumlari.set(gun, halka)

    if (halka === 'tam') {
      blok += 1
      if (blok === KALKAN_KAZANMA_TAM_SAYISI) {
        hak = Math.min(EN_COK_KALKAN_HAKKI, hak + 1)
        blok = 0
      }
    } else {
      blok = 0
    }

    uzunluk += 1
    oncekiHalkali = true
    if (gun === bugunGunu) {
      bugunDahil = true
    }
  }

  return {
    uzunluk,
    hak,
    blok,
    kalkanGunleri,
    sonKalkanGunu: kalkanGunleri.at(-1) ?? null,
    bugunDahil,
    gunDurumlari,
  }
}
