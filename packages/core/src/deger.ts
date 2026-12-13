import { esikDegerlendir, esikDegerlendirMs } from './degerlendirme.ts'
import { gecePenceresiMs, gunEkle, type GunAnahtari } from './gun.ts'
import { metrikBilgisi, metrikBirimEtiketi, oturumMetrikKurali } from './metrikler.ts'
import {
  DAKIKA_MS,
  gunlukOturumSuresiMs,
  oturumlariGunlereDilimle,
  type GunlukOturumDilimi,
  type ZamanAraligi,
} from './oturum.ts'
import type { Girdi, GunlukMetrik, Hedef, HedefSurumu, ManuelIsaret, Sonuc, Yon } from './tipler.ts'

export interface GirdiDizini {
  readonly __dizin: true
  readonly girdi: Girdi
  readonly surumlerHedefeGore: ReadonlyMap<string, readonly HedefSurumu[]>
  readonly isaretAnahtaraGore: ReadonlyMap<string, ManuelIsaret>
  readonly metriklerGunVeMetrigeGore: ReadonlyMap<string, readonly GunlukMetrik[]>
  readonly oturumlarGuneGore: ReadonlyMap<GunAnahtari, readonly GunlukOturumDilimi[]>
  readonly gecePencereOnbellegi: Map<GunAnahtari, ZamanAraligi>
  readonly oturumSureOnbellegi: Map<string, number>
}

function hedefGunBirlesikAnahtar(hedefId: string, gun: GunAnahtari): string {
  return `${hedefId}\u0000${gun}`
}

function metrikGunBirlesikAnahtar(metrik: string, gun: GunAnahtari): string {
  return `${metrik}\u0000${gun}`
}

function dakikaMetrigiMi(metrik: string): boolean {
  return metrikBirimEtiketi(metrik) === 'dk'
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

  const oturumlarGuneGore = oturumlariGunlereDilimle(girdi.oturumlar ?? [], girdi.ayarlar)

  return {
    __dizin: true,
    girdi,
    surumlerHedefeGore,
    isaretAnahtaraGore,
    metriklerGunVeMetrigeGore,
    oturumlarGuneGore,
    gecePencereOnbellegi: new Map<GunAnahtari, ZamanAraligi>(),
    oturumSureOnbellegi: new Map<string, number>(),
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
  sureMs?: number | undefined
  manuel: boolean
  not: string
}

function dizindenOturumSuresiMs(
  metrik: string,
  gun: GunAnahtari,
  dizin: GirdiDizini,
): number | undefined {
  const kural = oturumMetrikKurali(metrik)
  if (!kural) return undefined

  const dilimler = dizin.oturumlarGuneGore.get(gun)
  if (!dilimler) return undefined

  const anahtar = metrikGunBirlesikAnahtar(metrik, gun)
  const onbellekte = dizin.oturumSureOnbellegi.get(anahtar)
  if (onbellekte !== undefined) return onbellekte

  let gecePenceresi: ZamanAraligi | undefined
  if (kural.pencere === 'gece') {
    gecePenceresi = dizin.gecePencereOnbellegi.get(gun)
    if (!gecePenceresi) {
      gecePenceresi = gecePenceresiMs(gun, dizin.girdi.ayarlar)
      dizin.gecePencereOnbellegi.set(gun, gecePenceresi)
    }
  }

  const sureMs = gunlukOturumSuresiMs(dilimler, kural, gun, dizin.girdi.ayarlar, gecePenceresi)
  dizin.oturumSureOnbellegi.set(anahtar, sureMs)
  return sureMs
}

/**
 * Bir hedefin tek bir gün için değerini çözer.
 * 1. O gün için manuel işaret varsa otomatik değeri tamamen geçersiz kılar (çift sayım olmaz).
 * 2. Oturum tabanlı metrikte o mantıksal güne ait herhangi bir kategoriden oturum telemetrisi varsa
 *    aralık birleşimiyle `toplamMs` hesaplanır (eşleşen aralık yoksa `0` döner; o günde hiç oturum yoksa `undefined`, K1).
 * 3. `daily_metrics` tablosundan kaynak önceliğine göre değer seçilir.
 */
export function gunDegerCozumu(
  hedef: Pick<Hedef, 'id' | 'metrik'>,
  gun: GunAnahtari,
  kaynak: Girdi | GirdiDizini,
): GunDegerCozumu {
  const dizin = dizinAl(kaynak)
  const dkMi = dakikaMetrigiMi(hedef.metrik)
  const manuel = dizin.isaretAnahtaraGore.get(hedefGunBirlesikAnahtar(hedef.id, gun))
  if (manuel !== undefined) {
    return {
      deger: manuel.deger,
      ...(dkMi ? { sureMs: Math.round(manuel.deger * DAKIKA_MS) } : {}),
      manuel: true,
      not: manuel.not,
    }
  }

  const oturumMs = dizindenOturumSuresiMs(hedef.metrik, gun, dizin)
  if (oturumMs !== undefined) {
    return {
      deger: oturumMs / DAKIKA_MS,
      sureMs: oturumMs,
      manuel: false,
      not: '',
    }
  }

  const adaylar =
    dizin.metriklerGunVeMetrigeGore.get(metrikGunBirlesikAnahtar(hedef.metrik, gun)) ?? []
  const deger = oncelikliMetrikDegeri(hedef.metrik, adaylar)
  return {
    deger,
    ...(deger !== undefined && dkMi ? { sureMs: Math.round(deger * DAKIKA_MS) } : {}),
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
  sureMs?: number | undefined
  manuel: boolean
}

/**
 * Haftanın 7 gününün (`haftaPazartesi`..`pazar`) günlük değerlerini toplar.
 * Dakika metriklerinde kayan nokta sürüklenmesini önlemek için tam sayı `toplamMs` üzerinden toplar (K5).
 * Her gün kendi manuel geçersiz kılmasıyla çözülür; 7 günün hiçbirinde veri yoksa `undefined` döner.
 */
export function haftaDegerCozumu(
  hedef: Pick<Hedef, 'id' | 'metrik'>,
  haftaPazartesi: GunAnahtari,
  kaynak: Girdi | GirdiDizini,
): HaftaDegerCozumu {
  const dizin = dizinAl(kaynak)
  const dkMi = dakikaMetrigiMi(hedef.metrik)
  let toplam = 0
  let toplamMs = 0
  let veriVar = false
  let manuelVar = false

  for (let i = 0; i < 7; i += 1) {
    const gun = gunEkle(haftaPazartesi, i)
    const cozum = gunDegerCozumu(hedef, gun, dizin)
    if (cozum.deger !== undefined) {
      if (dkMi) {
        toplamMs += cozum.sureMs ?? Math.round(cozum.deger * DAKIKA_MS)
      } else {
        toplam += cozum.deger
      }
      veriVar = true
    }
    if (cozum.manuel) {
      manuelVar = true
    }
  }

  if (!veriVar) {
    return { deger: undefined, manuel: manuelVar }
  }

  if (dkMi) {
    return {
      deger: toplamMs / DAKIKA_MS,
      sureMs: toplamMs,
      manuel: manuelVar,
    }
  }

  return {
    deger: toplam,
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

/**
 * Çözülmüş bir gün veya hafta değerini değerlendirir:
 * `sureMs` mevcutsa K5 gereği tam sayı milisaniye eşiğiyle, değilse doğrudan sayısal eşikle karşılaştırır.
 */
export function cozumDegerlendir(
  yon: Yon,
  surum: Pick<HedefSurumu, 'tamEsik' | 'bronzEsik'>,
  cozum: { deger: number | undefined; sureMs?: number | undefined },
): Sonuc {
  if (cozum.deger === undefined) return 'yok'
  if (cozum.sureMs !== undefined) {
    return esikDegerlendirMs(yon, surum, cozum.sureMs)
  }
  return esikDegerlendir(yon, surum, cozum.deger)
}
