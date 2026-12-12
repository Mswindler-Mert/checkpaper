import { gunEkle, type GunAnahtari } from './gun.ts'
import { metrikBilgisi } from './metrikler.ts'
import type { Girdi, GunlukMetrik, Hedef, HedefSurumu, ManuelIsaret } from './tipler.ts'

export interface GirdiDizini {
  readonly __dizin: true
  readonly girdi: Girdi
  readonly surumlerHedefeGore: ReadonlyMap<string, readonly HedefSurumu[]>
  readonly isaretAnahtaraGore: ReadonlyMap<string, ManuelIsaret>
  readonly metriklerGunVeMetrigeGore: ReadonlyMap<string, readonly GunlukMetrik[]>
}

function hedefGunBirlesikAnahtar(hedefId: string, gun: GunAnahtari): string {
  return `${hedefId}\u0000${gun}`
}

function metrikGunBirlesikAnahtar(metrik: string, gun: GunAnahtari): string {
  return `${metrik}\u0000${gun}`
}

export function girdiDiziniMi(deger: Girdi | GirdiDizini): deger is GirdiDizini {
  return '__dizin' in deger
}

/** Döngü içinde dizi taraması yapmamak için girdiyi tek seferde `Map` yapılarına dizinler. */
export function dizinOlustur(girdi: Girdi): GirdiDizini {
  const surumlerHedefeGore = new Map<string, HedefSurumu[]>()
  for (const surum of girdi.surumler) {
    const mevcut = surumlerHedefeGore.get(surum.hedefId)
    if (mevcut) {
      mevcut.push(surum)
    } else {
      surumlerHedefeGore.set(surum.hedefId, [surum])
    }
  }

  const isaretAnahtaraGore = new Map<string, ManuelIsaret>()
  for (const isaret of girdi.isaretler) {
    isaretAnahtaraGore.set(hedefGunBirlesikAnahtar(isaret.hedefId, isaret.tarih), isaret)
  }

  const metriklerGunVeMetrigeGore = new Map<string, GunlukMetrik[]>()
  for (const kayit of girdi.metrikler) {
    const anahtar = metrikGunBirlesikAnahtar(kayit.metrik, kayit.tarih)
    const mevcut = metriklerGunVeMetrigeGore.get(anahtar)
    if (mevcut) {
      mevcut.push(kayit)
    } else {
      metriklerGunVeMetrigeGore.set(anahtar, [kayit])
    }
  }

  return {
    __dizin: true,
    girdi,
    surumlerHedefeGore,
    isaretAnahtaraGore,
    metriklerGunVeMetrigeGore,
  }
}

export function dizinAl(kaynak: Girdi | GirdiDizini): GirdiDizini {
  return girdiDiziniMi(kaynak) ? kaynak : dizinOlustur(kaynak)
}

/**
 * Aynı gün ve metrik için birden çok `daily_metrics` satırı varsa kaynakları toplamaz;
 * metriğin `kaynakOnceligi` sırasına göre tek bir kaynağı seçer.
 */
export function oncelikliMetrikDegeri(
  metrik: string,
  adaylar: readonly GunlukMetrik[],
): number | undefined {
  if (adaylar.length === 0) return undefined
  if (adaylar.length === 1) return adaylar[0]?.deger

  const oncelik = metrikBilgisi(metrik)?.kaynakOnceligi ?? []
  for (const kaynak of oncelik) {
    const eslesen = adaylar.find((a) => a.kaynak === kaynak)
    if (eslesen !== undefined) return eslesen.deger
  }

  // Tanımsız kaynaklar arasında satır sırasından bağımsız deterministik seçim.
  let secilen = adaylar[0]
  for (const aday of adaylar) {
    if (secilen === undefined || aday.kaynak < secilen.kaynak) {
      secilen = aday
    }
  }
  return secilen?.deger
}

export interface GunDegerCozumu {
  deger: number | undefined
  manuel: boolean
  not: string
}

/**
 * Bir hedefin tek bir gün için değerini çözer.
 * O gün için manuel işaret varsa otomatik değeri tamamen geçersiz kılar (çift sayım olmaz).
 */
export function gunDegerCozumu(
  hedef: Pick<Hedef, 'id' | 'metrik'>,
  gun: GunAnahtari,
  kaynak: Girdi | GirdiDizini,
): GunDegerCozumu {
  const dizin = dizinAl(kaynak)
  const manuel = dizin.isaretAnahtaraGore.get(hedefGunBirlesikAnahtar(hedef.id, gun))
  if (manuel !== undefined) {
    return { deger: manuel.deger, manuel: true, not: manuel.not }
  }

  const adaylar =
    dizin.metriklerGunVeMetrigeGore.get(metrikGunBirlesikAnahtar(hedef.metrik, gun)) ?? []
  return {
    deger: oncelikliMetrikDegeri(hedef.metrik, adaylar),
    manuel: false,
    not: '',
  }
}

/** Bir hedefin verilen gün için sayısal değerini döndürür; veri yoksa `undefined`. */
export function gunDegeri(
  hedef: Pick<Hedef, 'id' | 'metrik'>,
  gun: GunAnahtari,
  kaynak: Girdi | GirdiDizini,
): number | undefined {
  return gunDegerCozumu(hedef, gun, kaynak).deger
}

export interface HaftaDegerCozumu {
  deger: number | undefined
  manuel: boolean
}

/**
 * Haftanın 7 gününün (`haftaPazartesi`..`pazar`) günlük değerlerini toplar.
 * Her gün kendi manuel geçersiz kılmasıyla çözülür; 7 günün hiçbirinde veri yoksa `undefined` döner.
 */
export function haftaDegerCozumu(
  hedef: Pick<Hedef, 'id' | 'metrik'>,
  haftaPazartesi: GunAnahtari,
  kaynak: Girdi | GirdiDizini,
): HaftaDegerCozumu {
  const dizin = dizinAl(kaynak)
  let toplam = 0
  let veriVar = false
  let manuelVar = false

  for (let i = 0; i < 7; i += 1) {
    const gun = gunEkle(haftaPazartesi, i)
    const cozum = gunDegerCozumu(hedef, gun, dizin)
    if (cozum.deger !== undefined) {
      toplam += cozum.deger
      veriVar = true
    }
    if (cozum.manuel) {
      manuelVar = true
    }
  }

  return {
    deger: veriVar ? toplam : undefined,
    manuel: manuelVar,
  }
}

export function haftaDegeri(
  hedef: Pick<Hedef, 'id' | 'metrik'>,
  haftaPazartesi: GunAnahtari,
  kaynak: Girdi | GirdiDizini,
): number | undefined {
  return haftaDegerCozumu(hedef, haftaPazartesi, kaynak).deger
}
