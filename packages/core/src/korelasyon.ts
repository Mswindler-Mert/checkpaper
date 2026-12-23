import { dizinAl, gunDegerCozumu, oncelikliMetrikDegeri, type GirdiDizini } from './deger.ts'
import {
  VARSAYILAN_SAAT_DILIMI,
  gunAnahtari,
  gunAraligi,
  gunEkle,
  yerelDakika,
  type GunAnahtari,
} from './gun.ts'
import { DAKIKA_MS, araliklariBirlestir } from './oturum.ts'
import type { Girdi, GunlukMetrik, Hedef } from './tipler.ts'

export const VARSAYILAN_HEDEF_UYKU_DK = 450
export const ANA_UYKU_ALT_SINIR_DK = 90
export const VARSAYILAN_KORELASYON_MIN_GUN = 7
export const VARSAYILAN_MIN_MUTLAK_R = 0.25
export const VARSAYILAN_MIN_YUZDE_FARK = 10

export interface UykuSeansi {
  baslangicMs: number
  bitisMs: number
}

export interface GunlukUykuOzeti {
  tarih: GunAnahtari
  anaUykuDk: number
  sekerlemeDk: number
  toplamUykuDk: number
  /** Gece yarısına göre yatma dakikası (ör. 23:30 = -30, 01:00 = 60); yalnızca metrik varsa `null`. */
  yatmaDakikasi: number | null
  /** Duvar saatine göre uyanma dakikası (ör. 07:30 = 450); yalnızca metrik varsa `null`. */
  uyanmaDakikasi: number | null
}

export interface UykuDuzenliligiOpsiyonlari {
  bugun?: GunAnahtari
  hedefUykuDk?: number
  saatDilimi?: string
  gunlukMetrikler?: readonly GunlukMetrik[]
}

export interface UykuDuzenliligiSonucu {
  hedefUykuDk: number
  ortalamaUykuDk: number | null
  son7GunBorcDk: number
  duzenlilikPuani: number
  veriGunSayisi: number
  gunlukler: GunlukUykuOzeti[]
}

export type KorelasyonCiftAnahtari =
  | 'uyku_ders_ayni_gun'
  | 'adim_uyku_ayni_gun'
  | 'gece_sosyal_ertesi_ders'
  | 'gece_sosyal_ertesi_uyku'

export interface KorelasyonBulgusu {
  anahtar: KorelasyonCiftAnahtari
  kaynakMetrik: string
  hedefMetrik: string
  gecikmeGun: 0 | 1
  orneklemSayisi: number
  yeterliVeri: boolean
  pearsonR: number | null
  ayrimEsigi: number | null
  esikUstuOrtalama: number | null
  esikAltiOrtalama: number | null
  yuzdeFark: number | null
  anlamliMi: boolean
  aciklama: string | null
}

export interface KorelasyonOpsiyonlari {
  minGun?: number
  minMutlakR?: number
  minYuzdeFark?: number
  uykuSeanslari?: readonly UykuSeansi[]
}

export interface KorelasyonAnaliziSonucu {
  minGun: number
  bulgular: KorelasyonBulgusu[]
  anlamliBulgular: KorelasyonBulgusu[]
}

/**
 * Bir uyku oturumunu uyanma (`bitisMs`) anının `Europe/Istanbul` (veya verilen saat dilimi)
 * takvim gününe bağlar. Böylece 23:00'te veya gece 00:00–04:00 arasında başlayıp sabah biten
 * uykular tutarlı biçimde uyanılan güne yazılır.
 */
export function uykuSeansiniGuneAta(
  seans: UykuSeansi,
  saatDilimi: string = VARSAYILAN_SAAT_DILIMI,
): GunAnahtari {
  if (!Number.isFinite(seans.baslangicMs) || !Number.isFinite(seans.bitisMs)) {
    throw new RangeError('Uyku seansı zamanları geçerli sayı olmalı')
  }
  if (seans.bitisMs <= seans.baslangicMs) {
    throw new RangeError('Uyku seansı bitiş zamanı başlangıçtan sonra olmalı')
  }
  return gunAnahtari(new Date(Math.round(seans.bitisMs)), '00:00', saatDilimi)
}

function geceYarisiMerkezliDakika(dakika: number): number {
  return dakika >= 12 * 60 ? dakika - 24 * 60 : dakika
}

function standartSapma(degerler: readonly number[]): number {
  if (degerler.length < 2) return 0
  let toplam = 0
  for (const d of degerler) toplam += d
  const ort = toplam / degerler.length
  let kareToplam = 0
  for (const d of degerler) {
    const fark = d - ort
    kareToplam += fark * fark
  }
  return Math.sqrt(kareToplam / degerler.length)
}

/**
 * Ham uyku oturumlarını örtüşmeleri birleştirerek uyanma günlerine göre gruplar;
 * her gün için ana uyku ve şekerleme toplamlarını dakika cinsinden üretir.
 */
export function uykuGunlukOzetleri(
  seanslar: readonly UykuSeansi[],
  saatDilimi: string = VARSAYILAN_SAAT_DILIMI,
  gunlukMetrikler: readonly GunlukMetrik[] = [],
): GunlukUykuOzeti[] {
  const birlesik = araliklariBirlestir(seanslar)
  const guneGore = new Map<GunAnahtari, Array<{ baslangicMs: number; bitisMs: number }>>()

  for (const seans of birlesik) {
    const gun = uykuSeansiniGuneAta(seans, saatDilimi)
    const mevcut = guneGore.get(gun)
    if (mevcut) {
      mevcut.push(seans)
    } else {
      guneGore.set(gun, [seans])
    }
  }

  const metrikHaritasi = new Map<GunAnahtari, GunlukMetrik[]>()
  for (const m of gunlukMetrikler) {
    if (m.metrik !== 'uyku_dk' || !Number.isFinite(m.deger) || m.deger <= 0) continue
    const mevcut = metrikHaritasi.get(m.tarih)
    if (mevcut) {
      mevcut.push(m)
    } else {
      metrikHaritasi.set(m.tarih, [m])
    }
  }

  const tumGunler = new Set<GunAnahtari>([...guneGore.keys(), ...metrikHaritasi.keys()])
  const siraliGunler = [...tumGunler].sort()
  const ozetler: GunlukUykuOzeti[] = []

  for (const tarih of siraliGunler) {
    const gunSeanslari = guneGore.get(tarih)
    const ilkSeans = gunSeanslari?.[0]
    if (gunSeanslari && ilkSeans) {
      let toplamMs = 0
      let enUzunSeans = ilkSeans
      for (const s of gunSeanslari) {
        const sure = s.bitisMs - s.baslangicMs
        toplamMs += sure
        if (sure > enUzunSeans.bitisMs - enUzunSeans.baslangicMs) {
          enUzunSeans = s
        }
      }

      const toplamUykuDk = Math.round(toplamMs / DAKIKA_MS)
      const enUzunDk = Math.round((enUzunSeans.bitisMs - enUzunSeans.baslangicMs) / DAKIKA_MS)
      const anaUykuMi = enUzunDk >= ANA_UYKU_ALT_SINIR_DK
      const anaUykuDk = anaUykuMi ? enUzunDk : 0
      const sekerlemeDk = Math.max(0, toplamUykuDk - anaUykuDk)

      const yatmaDakikasi = anaUykuMi
        ? geceYarisiMerkezliDakika(yerelDakika(new Date(enUzunSeans.baslangicMs), saatDilimi))
        : null
      const uyanmaDakikasi = anaUykuMi
        ? yerelDakika(new Date(enUzunSeans.bitisMs), saatDilimi)
        : null

      ozetler.push({
        tarih,
        anaUykuDk,
        sekerlemeDk,
        toplamUykuDk,
        yatmaDakikasi,
        uyanmaDakikasi,
      })
      continue
    }

    const adaylar = metrikHaritasi.get(tarih) ?? []
    const deger = oncelikliMetrikDegeri('uyku_dk', adaylar)
    if (deger !== undefined && deger > 0) {
      const yuvarlak = Math.round(deger)
      const anaUykuDk = yuvarlak >= ANA_UYKU_ALT_SINIR_DK ? yuvarlak : 0
      ozetler.push({
        tarih,
        anaUykuDk,
        sekerlemeDk: Math.max(0, yuvarlak - anaUykuDk),
        toplamUykuDk: yuvarlak,
        yatmaDakikasi: null,
        uyanmaDakikasi: null,
      })
    }
  }

  return ozetler
}

/**
 * Uyanma gününe atanmış uyku verilerinden ana uyku + şekerleme özetini, son 7 günlük uyku
 * borcunu (`hedefUykuDk` varsayılan `450` dk = 7.5 saat) ve `0-100` arası uyku düzenlilik
 * puanını hesaplar.
 */
export function uykuDuzenliligiHesapla(
  seanslar: readonly UykuSeansi[],
  opsiyonlar: UykuDuzenliligiOpsiyonlari = {},
): UykuDuzenliligiSonucu {
  const saatDilimi = opsiyonlar.saatDilimi ?? VARSAYILAN_SAAT_DILIMI
  const hedefUykuDk = opsiyonlar.hedefUykuDk ?? VARSAYILAN_HEDEF_UYKU_DK
  const tumGunlukler = uykuGunlukOzetleri(seanslar, saatDilimi, opsiyonlar.gunlukMetrikler ?? [])

  const bugunSiniri = opsiyonlar.bugun
  const gunlukler =
    bugunSiniri !== undefined ? tumGunlukler.filter((g) => g.tarih <= bugunSiniri) : tumGunlukler

  if (gunlukler.length === 0) {
    return {
      hedefUykuDk,
      ortalamaUykuDk: null,
      son7GunBorcDk: 0,
      duzenlilikPuani: 0,
      veriGunSayisi: 0,
      gunlukler: [],
    }
  }

  const sonGunKaydi = gunlukler.at(-1)
  if (!sonGunKaydi) {
    return {
      hedefUykuDk,
      ortalamaUykuDk: null,
      son7GunBorcDk: 0,
      duzenlilikPuani: 0,
      veriGunSayisi: 0,
      gunlukler: [],
    }
  }
  const referansGun = bugunSiniri ?? sonGunKaydi.tarih
  const yediGunBaslangic = gunEkle(referansGun, -6)
  const son7Gun = gunlukler.filter((g) => g.tarih >= yediGunBaslangic && g.tarih <= referansGun)

  let son7Toplam = 0
  for (const g of son7Gun) son7Toplam += g.toplamUykuDk
  const son7GunBorcDk = Math.max(0, Math.round(son7Gun.length * hedefUykuDk - son7Toplam))

  const pencere = gunlukler.slice(-14)
  let toplamDk = 0
  for (const g of pencere) toplamDk += g.toplamUykuDk
  const ortalamaUykuDk = Math.round(toplamDk / pencere.length)

  if (pencere.length < 2) {
    return {
      hedefUykuDk,
      ortalamaUykuDk,
      son7GunBorcDk,
      duzenlilikPuani: 0,
      veriGunSayisi: gunlukler.length,
      gunlukler,
    }
  }

  const sureSapma = standartSapma(pencere.map((g) => g.toplamUykuDk))
  const sureTutarlilik = Math.max(0, 100 - sureSapma * 0.8)
  const yeterlilik =
    hedefUykuDk > 0
      ? Math.max(0, 100 - (Math.abs(ortalamaUykuDk - hedefUykuDk) / hedefUykuDk) * 100)
      : 100

  const yatmaSaatleri = pencere.map((g) => g.yatmaDakikasi).filter((d): d is number => d !== null)
  const uyanmaSaatleri = pencere.map((g) => g.uyanmaDakikasi).filter((d): d is number => d !== null)

  let hamPuan: number
  if (yatmaSaatleri.length >= 2 && uyanmaSaatleri.length >= 2) {
    const zamanSapma = (standartSapma(yatmaSaatleri) + standartSapma(uyanmaSaatleri)) / 2
    const zamanTutarlilik = Math.max(0, 100 - zamanSapma * 0.8)
    hamPuan = 0.45 * zamanTutarlilik + 0.35 * sureTutarlilik + 0.2 * yeterlilik
  } else {
    hamPuan = 0.65 * sureTutarlilik + 0.35 * yeterlilik
  }

  const duzenlilikPuani = Math.max(0, Math.min(100, Math.round(hamPuan)))

  return {
    hedefUykuDk,
    ortalamaUykuDk,
    son7GunBorcDk,
    duzenlilikPuani,
    veriGunSayisi: gunlukler.length,
    gunlukler,
  }
}

interface CiftTanimi {
  anahtar: KorelasyonCiftAnahtari
  kaynakMetrik: string
  hedefMetrik: string
  gecikmeGun: 0 | 1
  varsayilanEsik: number
}

const KORELASYON_CIFTLERI: readonly CiftTanimi[] = Object.freeze([
  {
    anahtar: 'uyku_ders_ayni_gun',
    kaynakMetrik: 'uyku_dk',
    hedefMetrik: 'ders_dk',
    gecikmeGun: 0,
    varsayilanEsik: 420,
  },
  {
    anahtar: 'adim_uyku_ayni_gun',
    kaynakMetrik: 'adim',
    hedefMetrik: 'uyku_dk',
    gecikmeGun: 0,
    varsayilanEsik: 8000,
  },
  {
    anahtar: 'gece_sosyal_ertesi_ders',
    kaynakMetrik: 'sosyal_gece_dk',
    hedefMetrik: 'ders_dk',
    gecikmeGun: 1,
    varsayilanEsik: 15,
  },
  {
    anahtar: 'gece_sosyal_ertesi_uyku',
    kaynakMetrik: 'sosyal_gece_dk',
    hedefMetrik: 'uyku_dk',
    gecikmeGun: 1,
    varsayilanEsik: 15,
  },
])

function pearsonKatsayisi(ciftler: ReadonlyArray<readonly [number, number]>): number {
  const n = ciftler.length
  if (n < 2) return 0
  let topX = 0
  let topY = 0
  for (const [x, y] of ciftler) {
    topX += x
    topY += y
  }
  const ortX = topX / n
  const ortY = topY / n

  let pay = 0
  let kareX = 0
  let kareY = 0
  for (const [x, y] of ciftler) {
    const dx = x - ortX
    const dy = y - ortY
    pay += dx * dy
    kareX += dx * dx
    kareY += dy * dy
  }

  const payda = Math.sqrt(kareX * kareY)
  if (payda === 0) return 0
  return Math.max(-1, Math.min(1, pay / payda))
}

function medyanHesapla(degerler: readonly number[]): number {
  const sirali = [...degerler].sort((a, b) => a - b)
  const orta = Math.floor(sirali.length / 2)
  if (sirali.length % 2 === 1) return sirali[orta] ?? 0
  return ((sirali[orta - 1] ?? 0) + (sirali[orta] ?? 0)) / 2
}

function ortalamaHesapla(degerler: readonly number[]): number {
  let toplam = 0
  for (const d of degerler) toplam += d
  return toplam / degerler.length
}

function dakikaKisaMetin(dk: number): string {
  const yuvarlak = Math.round(dk)
  if (yuvarlak >= 60 && yuvarlak % 60 === 0) {
    return `${yuvarlak / 60} saat`
  }
  return `${yuvarlak} dk`
}

function bulguAciklamasiUret(
  tanim: CiftTanimi,
  esik: number,
  ustOrt: number,
  altOrt: number,
  yuzdeFark: number,
): string {
  const oran = Math.abs(Math.round(yuzdeFark))
  const artiyor = yuzdeFark >= 0
  const ustYuvarlak = Math.round(ustOrt)
  const altYuvarlak = Math.round(altOrt)

  switch (tanim.anahtar) {
    case 'uyku_ders_ayni_gun':
      return `${dakikaKisaMetin(esik)} ve üzeri uyuduğun günlerde ders süren ortalama %${oran} daha ${artiyor ? 'yüksek' : 'düşük'} (${ustYuvarlak} dk vs ${altYuvarlak} dk).`
    case 'adim_uyku_ayni_gun':
      return `${Math.round(esik).toLocaleString('tr-TR')} adım ve üzeri attığın günlerde uyku süren ortalama %${oran} daha ${artiyor ? 'uzun' : 'kısa'} (${ustYuvarlak} dk vs ${altYuvarlak} dk).`
    case 'gece_sosyal_ertesi_ders':
      return `Gece ${Math.round(esik)} dk ve üzeri sosyal medya kullandığın gecelerin ertesi günü ders süren ortalama %${oran} ${artiyor ? 'artıyor' : 'düşüyor'} (${ustYuvarlak} dk vs ${altYuvarlak} dk).`
    case 'gece_sosyal_ertesi_uyku':
      return `Gece ${Math.round(esik)} dk ve üzeri sosyal medya kullandığın gecelerin sabahında uyku süren ortalama %${oran} ${artiyor ? 'uzuyor' : 'kısalıyor'} (${ustYuvarlak} dk vs ${altYuvarlak} dk).`
  }
}

/**
 * Günlük metrik ve oturum özetlerinden örneklem korumalı (`minGun = 7`) Pearson `r` korelasyonunu,
 * eşik üstü/altı grup ortalaması yüzde farkını ve anlamlı davranış içgörüsü cümlelerini üretir.
 */
export function korelasyonAnaliziHesapla(
  kaynak: Girdi | GirdiDizini,
  opsiyonlar: KorelasyonOpsiyonlari = {},
): KorelasyonAnaliziSonucu {
  const dizin = dizinAl(kaynak)
  const minGun = Math.max(2, opsiyonlar.minGun ?? VARSAYILAN_KORELASYON_MIN_GUN)
  const minMutlakR = opsiyonlar.minMutlakR ?? VARSAYILAN_MIN_MUTLAK_R
  const minYuzdeFark = opsiyonlar.minYuzdeFark ?? VARSAYILAN_MIN_YUZDE_FARK

  const uykuOzetHaritasi = new Map<GunAnahtari, number>()
  if (opsiyonlar.uykuSeanslari && opsiyonlar.uykuSeanslari.length > 0) {
    for (const ozet of uykuGunlukOzetleri(
      opsiyonlar.uykuSeanslari,
      dizin.girdi.ayarlar.saatDilimi,
    )) {
      uykuOzetHaritasi.set(ozet.tarih, ozet.toplamUykuDk)
    }
  }

  const hedefMetrikHaritasi = new Map<string, Pick<Hedef, 'id' | 'metrik'>>()
  for (const hedef of dizin.girdi.hedefler) {
    if (!hedefMetrikHaritasi.has(hedef.metrik)) {
      hedefMetrikHaritasi.set(hedef.metrik, { id: hedef.id, metrik: hedef.metrik })
    }
  }

  let enErken: GunAnahtari | undefined
  let enGec: GunAnahtari | undefined
  const tarihKaydet = (t: GunAnahtari) => {
    if (enErken === undefined || t < enErken) enErken = t
    if (enGec === undefined || t > enGec) enGec = t
  }

  for (const m of dizin.girdi.metrikler) tarihKaydet(m.tarih)
  for (const i of dizin.girdi.isaretler) tarihKaydet(i.tarih)
  for (const gun of dizin.oturumlarGuneGore.keys()) tarihKaydet(gun)
  for (const gun of uykuOzetHaritasi.keys()) tarihKaydet(gun)

  const tumGunler: GunAnahtari[] =
    enErken !== undefined && enGec !== undefined ? [...gunAraligi(enErken, enGec)] : []

  const degerOnbellek = new Map<string, number | undefined>()
  const metrikDegeriAl = (metrik: string, gun: GunAnahtari): number | undefined => {
    const anahtar = `${metrik}\u0000${gun}`
    if (degerOnbellek.has(anahtar)) return degerOnbellek.get(anahtar)

    let deger: number | undefined
    if (metrik === 'uyku_dk' && uykuOzetHaritasi.has(gun)) {
      deger = uykuOzetHaritasi.get(gun)
    } else {
      const vekilHedef = hedefMetrikHaritasi.get(metrik) ?? {
        id: `__korelasyon_${metrik}__`,
        metrik,
      }
      deger = gunDegerCozumu(vekilHedef, gun, dizin).deger
    }

    degerOnbellek.set(anahtar, deger)
    return deger
  }

  const bulgular: KorelasyonBulgusu[] = []
  for (const tanim of KORELASYON_CIFTLERI) {
    const ciftler: Array<readonly [number, number]> = []
    for (const gun of tumGunler) {
      const x = metrikDegeriAl(tanim.kaynakMetrik, gun)
      const y = metrikDegeriAl(tanim.hedefMetrik, gunEkle(gun, tanim.gecikmeGun))
      if (x !== undefined && y !== undefined && Number.isFinite(x) && Number.isFinite(y)) {
        ciftler.push([x, y])
      }
    }

    const orneklemSayisi = ciftler.length
    if (orneklemSayisi < minGun) {
      bulgular.push({
        anahtar: tanim.anahtar,
        kaynakMetrik: tanim.kaynakMetrik,
        hedefMetrik: tanim.hedefMetrik,
        gecikmeGun: tanim.gecikmeGun,
        orneklemSayisi,
        yeterliVeri: false,
        pearsonR: null,
        ayrimEsigi: null,
        esikUstuOrtalama: null,
        esikAltiOrtalama: null,
        yuzdeFark: null,
        anlamliMi: false,
        aciklama: null,
      })
      continue
    }

    const pearsonR = Number(pearsonKatsayisi(ciftler).toFixed(4))

    let esik = tanim.varsayilanEsik
    let ustGrup = ciftler.filter(([x]) => x >= esik).map(([, y]) => y)
    let altGrup = ciftler.filter(([x]) => x < esik).map(([, y]) => y)

    if (ustGrup.length === 0 || altGrup.length === 0) {
      const medyan = medyanHesapla(ciftler.map(([x]) => x))
      esik = medyan
      ustGrup = ciftler.filter(([x]) => x > medyan).map(([, y]) => y)
      altGrup = ciftler.filter(([x]) => x <= medyan).map(([, y]) => y)
      if (ustGrup.length === 0 || altGrup.length === 0) {
        ustGrup = ciftler.filter(([x]) => x >= medyan).map(([, y]) => y)
        altGrup = ciftler.filter(([x]) => x < medyan).map(([, y]) => y)
      }
    }

    let esikUstuOrtalama: number | null = null
    let esikAltiOrtalama: number | null = null
    let yuzdeFark: number | null = null

    if (ustGrup.length > 0 && altGrup.length > 0) {
      esikUstuOrtalama = Number(ortalamaHesapla(ustGrup).toFixed(2))
      esikAltiOrtalama = Number(ortalamaHesapla(altGrup).toFixed(2))
      if (esikAltiOrtalama > 0) {
        yuzdeFark = Number(
          (((esikUstuOrtalama - esikAltiOrtalama) / esikAltiOrtalama) * 100).toFixed(2),
        )
      }
    }

    const anlamliMi =
      Math.abs(pearsonR) >= minMutlakR && yuzdeFark !== null && Math.abs(yuzdeFark) >= minYuzdeFark

    const aciklama =
      anlamliMi && esikUstuOrtalama !== null && esikAltiOrtalama !== null && yuzdeFark !== null
        ? bulguAciklamasiUret(tanim, esik, esikUstuOrtalama, esikAltiOrtalama, yuzdeFark)
        : null

    bulgular.push({
      anahtar: tanim.anahtar,
      kaynakMetrik: tanim.kaynakMetrik,
      hedefMetrik: tanim.hedefMetrik,
      gecikmeGun: tanim.gecikmeGun,
      orneklemSayisi,
      yeterliVeri: true,
      pearsonR,
      ayrimEsigi: esik,
      esikUstuOrtalama,
      esikAltiOrtalama,
      yuzdeFark,
      anlamliMi,
      aciklama,
    })
  }

  return {
    minGun,
    bulgular,
    anlamliBulgular: bulgular.filter((b) => b.anlamliMi),
  }
}
