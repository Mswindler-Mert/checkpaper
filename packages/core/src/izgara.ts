import { gunEkle, haftaBaslangici, type GunAnahtari } from './gun.ts'
import type { Halka } from './tipler.ts'

/**
 * Yıllık ızgaradaki bir günün görünür durumu.
 * `eksik` = geçmişte boş kalan gün; `suruyor` = henüz kapanmamış bugün; `once` = ilk hedeften önceki gün;
 * `gelecek` = bugünden sonraki gün (haftanın kalan hücreleri).
 */
export type IzgaraDurumu =
  'tam' | 'bronz' | 'kalkan' | 'eksik' | 'notr' | 'suruyor' | 'once' | 'gelecek'

export interface IzgaraGunu {
  gun: GunAnahtari
  durum: IzgaraDurumu
}

export interface IzgaraAyEtiketi {
  /** Etiketin başladığı hafta sütunu (0 tabanlı). */
  sutun: number
  /** 1-12. */
  ay: number
}

export interface YillikIzgara {
  /** Pazartesi başlangıçlı hafta sütunları; her sütunda 7 gün (Pzt..Paz). */
  haftalar: IzgaraGunu[][]
  ayEtiketleri: IzgaraAyEtiketi[]
  sayilar: { tam: number; bronz: number; kalkan: number; eksik: number; notr: number }
}

export const IZGARA_HAFTA_SAYISI = 53

/** Ay etiketleri arasında en az bu kadar sütun bulunmazsa önceki etiket atılır (üst üste binmez). */
const AY_ETIKETI_MIN_ARALIK = 3

function izgaraDurumu(
  gun: GunAnahtari,
  bugun: GunAnahtari,
  halka: Halka | undefined,
): IzgaraDurumu {
  if (gun > bugun) return 'gelecek'
  if (halka === undefined) return 'once'
  if (halka === 'yok') return gun === bugun ? 'suruyor' : 'eksik'
  return halka
}

/**
 * `durumOzeti().zincir.gunDurumlari` haritasından GitHub tarzı yıllık ızgarayı üretir:
 * son `haftaSayisi` hafta (bugünün haftası dahil), pazartesi başlangıçlı sütunlar.
 */
export function yillikIzgara(
  gunDurumlari: ReadonlyMap<GunAnahtari, Halka>,
  bugun: GunAnahtari,
  haftaSayisi: number = IZGARA_HAFTA_SAYISI,
): YillikIzgara {
  const sayi = Math.max(1, Math.trunc(haftaSayisi))
  const ilkPazartesi = haftaBaslangici(gunEkle(bugun, -(sayi - 1) * 7))
  const sayilar = { tam: 0, bronz: 0, kalkan: 0, eksik: 0, notr: 0 }
  const haftalar: IzgaraGunu[][] = []
  const ayEtiketleri: IzgaraAyEtiketi[] = []
  let oncekiAy = 0

  for (let sutun = 0; sutun < sayi; sutun++) {
    const pazartesi = gunEkle(ilkPazartesi, sutun * 7)
    const hafta: IzgaraGunu[] = []
    for (let i = 0; i < 7; i++) {
      const gun = gunEkle(pazartesi, i)
      const durum = izgaraDurumu(gun, bugun, gunDurumlari.get(gun))
      if (durum in sayilar) sayilar[durum as keyof typeof sayilar] += 1
      hafta.push({ gun, durum })
    }
    haftalar.push(hafta)

    // Ay adı haftanın ilk gününden okunur: gün anahtarı zaten doğrulanmış `YYYY-MM-DD`.
    const ay = Number(pazartesi.slice(5, 7))
    if (ay !== oncekiAy) {
      const onceki = ayEtiketleri.at(-1)
      if (onceki !== undefined && sutun - onceki.sutun < AY_ETIKETI_MIN_ARALIK) {
        ayEtiketleri.pop()
      }
      ayEtiketleri.push({ sutun, ay })
      oncekiAy = ay
    }
  }

  return { haftalar, ayEtiketleri, sayilar }
}
