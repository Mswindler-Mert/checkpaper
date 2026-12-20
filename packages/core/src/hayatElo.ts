import { dizinAl, type GirdiDizini } from './deger.ts'
import { gunAraligi, gunEkle, haftaBaslangici, isoHaftaGunu, type GunAnahtari } from './gun.ts'
import { gunHalkasi, type HamHalka } from './halka.ts'
import { haftaHalkasi } from './hafta.ts'
import { ilkGecerliBaslangic } from './surum.ts'
import type { Girdi } from './tipler.ts'
import { zincirHesapla } from './zincir.ts'

export const BASLANGIC_ELO = 1200
export const TABAN_ELO = 800
export const ELO_KALIBRASYON_GUN_SAYISI = 14
export const ELO_KALIBRASYON_K = 28
export const ELO_STANDART_K = 20
export const ELO_BRONZ_SKOR = 0.65

export type HayatEloUnvani = 'Baslangic' | 'Duzenli' | 'Odakli' | 'Usta' | 'Efsane'
export type EloHalkaDurumu = 'tam' | 'bronz' | 'kalkan' | 'bos' | 'notr'

export interface HayatEloGunKaydi {
  tarih: GunAnahtari
  elo: number
  degisim: number
  halka: EloHalkaDurumu
  /** Kapanmış pazar günlerinde haftalık hedef halkası da değerlendirildiyse dolu olur. */
  haftalikHalka?: HamHalka | undefined
  /** Bugün henüz kapanmamışken geçici önizleme/devam durumuysa `true`. */
  devamEdenBugun?: boolean | undefined
}

export interface HayatEloSonucu {
  guncelElo: number
  zirveElo: number
  son7GunDegisim: number
  son30GunDegisim: number
  aktifGunSayisi: number
  unvan: HayatEloUnvani
  zamanSerisi: HayatEloGunKaydi[]
}

/**
 * Verilen ELO puanındaki beklenen performans skorunu (`0..1`) hesaplar.
 * Puan yükseldikçe beklenen performans artar; böylece yüksek ELO'yu korumak zorlaşır,
 * düşük ELO'dan toparlanmak kolaylaşır (`1200` başlangıçta beklenen skor `0.5`).
 */
export function beklenenEloSkoru(elo: number): number {
  return 1 / (1 + 10 ** ((BASLANGIC_ELO - elo) / 400))
}

/** ELO puanına karşılık gelen Türkçe seviye unvanını döndürür. */
export function hayatEloUnvani(elo: number): HayatEloUnvani {
  if (elo >= 1600) return 'Efsane'
  if (elo >= 1475) return 'Usta'
  if (elo >= 1350) return 'Odakli'
  if (elo >= 1250) return 'Duzenli'
  return 'Baslangic'
}

function halkaGercekSkoru(halka: 'tam' | 'bronz' | 'bos'): number {
  if (halka === 'tam') return 1.0
  if (halka === 'bronz') return ELO_BRONZ_SKOR
  return 0.0
}

function eloAdimiUygula(mevcutElo: number, gercekSkor: number, kFaktoru: number): number {
  const beklenen = beklenenEloSkoru(mevcutElo)
  const hamYeni = Math.round(mevcutElo + kFaktoru * (gercekSkor - beklenen))
  return Math.max(TABAN_ELO, hamYeni)
}

/**
 * Kronolojik günlük halkalardan (`tam`, `bronz`, `kalkan`, `bos`, `notr`) ve kapanmış haftalık
 * hedef sonuçlarından adaptif Hayat ELO'su puanını ve zaman serisini hesaplar.
 */
export function hayatEloHesapla(
  kaynak: Girdi | GirdiDizini,
  bugunGunu: GunAnahtari,
): HayatEloSonucu {
  const dizin = dizinAl(kaynak)

  let enErkenTarih: GunAnahtari | undefined
  for (const hedef of dizin.girdi.hedefler) {
    const ilk = ilkGecerliBaslangic(dizin.surumlerHedefeGore.get(hedef.id) ?? [])
    if (ilk !== undefined && ilk <= bugunGunu) {
      const aday = hedef.periyot === 'haftalik' ? haftaBaslangici(ilk) : ilk
      if (enErkenTarih === undefined || aday < enErkenTarih) {
        enErkenTarih = aday
      }
    }
  }

  if (enErkenTarih === undefined || enErkenTarih > bugunGunu) {
    return {
      guncelElo: BASLANGIC_ELO,
      zirveElo: BASLANGIC_ELO,
      son7GunDegisim: 0,
      son30GunDegisim: 0,
      aktifGunSayisi: 0,
      unvan: hayatEloUnvani(BASLANGIC_ELO),
      zamanSerisi: [],
    }
  }

  const hamHalkalar: Array<readonly [GunAnahtari, HamHalka]> = []
  for (const gun of gunAraligi(enErkenTarih, bugunGunu)) {
    hamHalkalar.push([gun, gunHalkasi(gun, dizin)])
  }
  const zincir = zincirHesapla(hamHalkalar, bugunGunu)

  let elo = BASLANGIC_ELO
  let zirveElo = BASLANGIC_ELO
  let aktifGunSayisi = 0
  const zamanSerisi: HayatEloGunKaydi[] = []

  for (const [gun] of hamHalkalar) {
    const zincirHalkasi = zincir.gunDurumlari.get(gun) ?? 'notr'
    const bugunMu = gun === bugunGunu
    const bugunHenuzBos = bugunMu && zincirHalkasi === 'yok'
    const oncekiElo = elo

    let seriHalkasi: EloHalkaDurumu
    if (zincirHalkasi === 'tam') {
      seriHalkasi = 'tam'
    } else if (zincirHalkasi === 'bronz') {
      seriHalkasi = 'bronz'
    } else if (zincirHalkasi === 'kalkan') {
      seriHalkasi = 'kalkan'
    } else if (zincirHalkasi === 'yok') {
      // Devam eden bugün henüz kapanmadığı için boş sayılmaz ve ELO düşürmez.
      seriHalkasi = bugunHenuzBos ? 'notr' : 'bos'
    } else {
      seriHalkasi = 'notr'
    }

    if (seriHalkasi === 'tam' || seriHalkasi === 'bronz' || seriHalkasi === 'bos') {
      const kFaktoru =
        aktifGunSayisi < ELO_KALIBRASYON_GUN_SAYISI ? ELO_KALIBRASYON_K : ELO_STANDART_K
      elo = eloAdimiUygula(elo, halkaGercekSkoru(seriHalkasi), kFaktoru)
      aktifGunSayisi += 1
    }

    let haftalikSonuc: HamHalka | undefined
    if (gun < bugunGunu && isoHaftaGunu(gun) === 7) {
      const hHalka = haftaHalkasi(haftaBaslangici(gun), bugunGunu, dizin)
      if (hHalka !== 'notr') {
        haftalikSonuc = hHalka
        const bazK =
          aktifGunSayisi < ELO_KALIBRASYON_GUN_SAYISI ? ELO_KALIBRASYON_K : ELO_STANDART_K
        const haftalikSkor = halkaGercekSkoru(hHalka === 'yok' ? 'bos' : hHalka)
        elo = eloAdimiUygula(elo, haftalikSkor, bazK * 0.5)
      }
    }

    if (elo > zirveElo) {
      zirveElo = elo
    }

    zamanSerisi.push({
      tarih: gun,
      elo,
      degisim: elo - oncekiElo,
      halka: seriHalkasi,
      ...(haftalikSonuc !== undefined ? { haftalikHalka: haftalikSonuc } : {}),
      ...(bugunMu ? { devamEdenBugun: true } : {}),
    })
  }

  const yediGunBaslangic = gunEkle(bugunGunu, -6)
  const otuzGunBaslangic = gunEkle(bugunGunu, -29)
  let son7GunDegisim = 0
  let son30GunDegisim = 0

  for (const kayit of zamanSerisi) {
    if (kayit.tarih >= otuzGunBaslangic && kayit.tarih <= bugunGunu) {
      son30GunDegisim += kayit.degisim
    }
    if (kayit.tarih >= yediGunBaslangic && kayit.tarih <= bugunGunu) {
      son7GunDegisim += kayit.degisim
    }
  }

  return {
    guncelElo: elo,
    zirveElo,
    son7GunDegisim,
    son30GunDegisim,
    aktifGunSayisi,
    unvan: hayatEloUnvani(elo),
    zamanSerisi,
  }
}
