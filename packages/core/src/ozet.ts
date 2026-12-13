import { siradakiAntrenman, type SiradakiAntrenman } from './antrenman.ts'
import {
  cozumDegerlendir,
  dizinAl,
  gunDegerCozumu,
  haftaDegerCozumu,
  type GirdiDizini,
} from './deger.ts'
import { bugun, gunAraligi, haftaBaslangici, type GunAnahtari } from './gun.ts'
import { gunHalkasi, type HamHalka } from './halka.ts'
import { haftalikGecerliSurum, haftaZinciriHesapla, type HaftaZinciriSonucu } from './hafta.ts'
import { kilometreTasi, type KilometreUnvani } from './kilometre.ts'
import { metrikBirimEtiketi } from './metrikler.ts'
import { gecerliSurum, hedefAktifMi, ilkGecerliBaslangic } from './surum.ts'
import type { Girdi, Halka, Hedef, Periyot, Sonuc, Yon } from './tipler.ts'
import { zincirHesapla } from './zincir.ts'

export interface Kart {
  hedefId: string
  baslik: string
  metrik: string
  periyot: Periyot
  yon: Yon
  birim: string
  sira: number
  arkaplandaGoster: boolean
  deger: number | undefined
  sureMs?: number | undefined
  bugunkuKatki: number | undefined
  tamEsik: number
  bronzEsik: number | null
  sonuc: Sonuc
  kesin: boolean
  manuel: boolean
  bugunManuel: boolean
  not: string
}

export interface DurumOzeti {
  bugun: GunAnahtari
  gunHalkasi: HamHalka
  zincir: {
    uzunluk: number
    hak: number
    blok: number
    unvan: KilometreUnvani
    sonraki: number
    kalkanGunleri: GunAnahtari[]
    sonKalkanGunu: GunAnahtari | null
    bugunDahil: boolean
    gunDurumlari: Map<GunAnahtari, Halka>
  }
  kalkanNotu: { gun: GunAnahtari } | null
  gunlukKartlar: Kart[]
  haftalikKartlar: Kart[]
  haftaZinciri: HaftaZinciriSonucu
  /** Son bilinen antrenman türünden türetilen Push/Pull/Bacak sırası; bilinen antrenman yoksa `null`. */
  siradakiAntrenman: SiradakiAntrenman | null
}

function hedefSirala(a: Hedef, b: Hedef): number {
  if (a.sira !== b.sira) return a.sira - b.sira
  if (a.baslik !== b.baslik) return a.baslik.localeCompare(b.baslik, 'tr')
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

/**
 * Verilen tek bir gün için aktif günlük hedeflerin kartlarını üretir.
 * Paneldeki Bugün ve Geçmiş ekranları aynı fonksiyonu kullanır.
 */
export function gunlukKartlariHesapla(
  gun: GunAnahtari,
  bugunGunu: GunAnahtari,
  kaynak: Girdi | GirdiDizini,
): Kart[] {
  const dizin = dizinAl(kaynak)
  const siraliHedefler = dizin.girdi.hedefler
    .filter((h) => h.periyot === 'gunluk')
    .sort(hedefSirala)

  const kartlar: Kart[] = []
  for (const hedef of siraliHedefler) {
    const surumler = dizin.surumlerHedefeGore.get(hedef.id) ?? []
    const surum = gecerliSurum(surumler, gun)
    if (!hedefAktifMi(hedef, surum, gun)) continue

    const cozum = gunDegerCozumu(hedef, gun, dizin)
    const sonuc = cozumDegerlendir(hedef.yon, surum, cozum)
    const kesin = gun < bugunGunu || hedef.yon !== 'en_cok'

    kartlar.push({
      hedefId: hedef.id,
      baslik: hedef.baslik,
      metrik: hedef.metrik,
      periyot: hedef.periyot,
      yon: hedef.yon,
      birim: metrikBirimEtiketi(hedef.metrik),
      sira: hedef.sira,
      arkaplandaGoster: hedef.arkaplandaGoster,
      deger: cozum.deger,
      ...(cozum.sureMs !== undefined ? { sureMs: cozum.sureMs } : {}),
      bugunkuKatki: cozum.deger,
      tamEsik: surum.tamEsik,
      bronzEsik: surum.bronzEsik,
      sonuc,
      kesin,
      manuel: cozum.manuel,
      bugunManuel: cozum.manuel,
      not: cozum.not,
    })
  }
  return kartlar
}

function haftalikKartlariHesapla(bugunGunu: GunAnahtari, dizin: GirdiDizini): Kart[] {
  const buHafta = haftaBaslangici(bugunGunu)
  const siraliHedefler = dizin.girdi.hedefler
    .filter((h) => h.periyot === 'haftalik')
    .sort(hedefSirala)

  const kartlar: Kart[] = []
  for (const hedef of siraliHedefler) {
    const surumler = dizin.surumlerHedefeGore.get(hedef.id) ?? []
    const surum = haftalikGecerliSurum(hedef, surumler, buHafta, bugunGunu)
    if (surum === undefined) continue

    const haftaCozum = haftaDegerCozumu(hedef, buHafta, dizin)
    const bugunCozum = gunDegerCozumu(hedef, bugunGunu, dizin)
    const sonuc = cozumDegerlendir(hedef.yon, surum, haftaCozum)

    kartlar.push({
      hedefId: hedef.id,
      baslik: hedef.baslik,
      metrik: hedef.metrik,
      periyot: hedef.periyot,
      yon: hedef.yon,
      birim: metrikBirimEtiketi(hedef.metrik),
      sira: hedef.sira,
      arkaplandaGoster: hedef.arkaplandaGoster,
      deger: haftaCozum.deger,
      ...(haftaCozum.sureMs !== undefined ? { sureMs: haftaCozum.sureMs } : {}),
      bugunkuKatki: bugunCozum.deger,
      tamEsik: surum.tamEsik,
      bronzEsik: surum.bronzEsik,
      sonuc,
      kesin: false,
      manuel: haftaCozum.manuel,
      bugunManuel: bugunCozum.manuel,
      not: bugunCozum.not,
    })
  }
  return kartlar
}

/**
 * Panel ve arkaplanın tek giriş noktası: ham girdiden bugünün kartlarını, halkasını,
 * günlük zincir/kalkan/kilometre taşını ve haftalık zincir özetini tek seferde üretir.
 */
export function durumOzeti(girdi: Girdi, simdi: Date): DurumOzeti {
  const dizin = dizinAl(girdi)
  const bugunGunu = bugun(simdi, girdi.ayarlar)

  let enErkenGunluk: GunAnahtari | undefined
  for (const hedef of girdi.hedefler) {
    if (hedef.periyot !== 'gunluk') continue
    const ilk = ilkGecerliBaslangic(dizin.surumlerHedefeGore.get(hedef.id) ?? [])
    if (ilk !== undefined && ilk <= bugunGunu) {
      if (enErkenGunluk === undefined || ilk < enErkenGunluk) {
        enErkenGunluk = ilk
      }
    }
  }

  const halkaDizisi: Array<readonly [GunAnahtari, HamHalka]> = []
  let sonKapaliAktifGun: GunAnahtari | undefined
  if (enErkenGunluk !== undefined) {
    for (const gun of gunAraligi(enErkenGunluk, bugunGunu)) {
      const halka = gunHalkasi(gun, dizin)
      halkaDizisi.push([gun, halka])
      if (gun < bugunGunu && halka !== 'notr') {
        sonKapaliAktifGun = gun
      }
    }
  }

  const bugunkuHalka =
    enErkenGunluk !== undefined ? (halkaDizisi.at(-1)?.[1] ?? 'notr') : gunHalkasi(bugunGunu, dizin)
  const zincir = zincirHesapla(halkaDizisi, bugunGunu)
  const tas = kilometreTasi(zincir.uzunluk)

  const kalkanNotu =
    sonKapaliAktifGun !== undefined && zincir.gunDurumlari.get(sonKapaliAktifGun) === 'kalkan'
      ? { gun: sonKapaliAktifGun }
      : null

  return {
    bugun: bugunGunu,
    gunHalkasi: bugunkuHalka,
    zincir: {
      uzunluk: zincir.uzunluk,
      hak: zincir.hak,
      blok: zincir.blok,
      unvan: tas.unvan,
      sonraki: tas.sonraki,
      kalkanGunleri: zincir.kalkanGunleri,
      sonKalkanGunu: zincir.sonKalkanGunu,
      bugunDahil: zincir.bugunDahil,
      gunDurumlari: zincir.gunDurumlari,
    },
    kalkanNotu,
    gunlukKartlar: gunlukKartlariHesapla(bugunGunu, bugunGunu, dizin),
    haftalikKartlar: haftalikKartlariHesapla(bugunGunu, dizin),
    haftaZinciri: haftaZinciriHesapla(bugunGunu, dizin),
    siradakiAntrenman: siradakiAntrenman(girdi, bugunGunu),
  }
}
