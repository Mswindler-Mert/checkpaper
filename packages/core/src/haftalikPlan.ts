import {
  cozumDegerlendir,
  dizinAl,
  gunDegerCozumu,
  haftaDegerCozumu,
  type GirdiDizini,
} from './deger.ts'
import { gunEkle, haftaBaslangici, haftaSonu, isoHaftaGunu, type GunAnahtari } from './gun.ts'
import {
  haftaHalkasi,
  haftalikGecerliSurum,
  haftaZinciriHesapla,
  type HaftaZinciriSonucu,
} from './hafta.ts'
import { metrikBilgisi, metrikBirimEtiketi } from './metrikler.ts'
import type { Girdi, Hedef, Sonuc, Yon } from './tipler.ts'

export type HaftalikSeriIvmesi = 'yukseliste' | 'korunuyor' | 'riskte' | 'baslangic' | 'notr'
export type HaftalikKotaDurumu = 'tamamlandi' | 'yolunda' | 'kritik' | 'limit_asildi'

/** Sürekli metriklerde kalan günlerde gereken hız planlanan hızın bu katını aşarsa gün kritiktir. */
export const HAFTALIK_KRITIK_HIZ_CARPANI = 1.5
/** `en_cok` hedeflerde kalan haftalık güvenli bütçe bu oranın altına inerse gün kritiktir. */
export const HAFTALIK_DUSUK_BUTCE_ORANI = 0.2

export interface HaftalikHedefPlani {
  hedefId: string
  baslik: string
  metrik: string
  birim: string
  yon: Yon
  arkaplandaGoster: boolean
  mevcutDeger: number
  bugunkuKatki: number
  tamEsik: number
  bronzEsik: number | null
  sonuc: Sonuc
  kalanGunSayisi: number
  /** `en_az` için tam eşiğe kalan miktar; `en_cok` için aşmadan kalan güvenli bütçe. */
  kalanTamMiktar: number
  /** `bronzEsik` varsa bronza kalan miktar / bütçe; yoksa `null`. */
  kalanBronzMiktar: number | null
  /** Bugün için önerilen kota (`en_az`: günlük hedef payı, `en_cok`: günlük güvenli tavan). */
  bugunOnerilenKota: number
  /** Bugünkü katkı düşüldükten sonra bugünkü kotadan kalan miktar. */
  bugunKalanKota: number
  /** Bronz eşik için bugün önerilen kota; `bronzEsik === null` ise `null`. */
  bronzOnerilenKota: number | null
  /** `en_cok` hedeflerde kalan haftalık güvenli bütçe; `en_az` hedeflerde `null`. */
  kalanGuvenliButce: number | null
  /** `en_cok` hedeflerde kalan günlere düşen günlük tavan bütçe; `en_az` hedeflerde `null`. */
  gunlukTavanButce: number | null
  kritikGun: boolean
  durum: HaftalikKotaDurumu
}

export interface HaftalikPlanOzeti {
  haftaBaslangici: GunAnahtari
  haftaSonu: GunAnahtari
  bugun: GunAnahtari
  kalanGunSayisi: number
  haftaZinciri: HaftaZinciriSonucu
  seriIvmesi: HaftalikSeriIvmesi
  kritikHedefSayisi: number
  hedefler: HaftalikHedefPlani[]
}

function hedefSirala(a: Hedef, b: Hedef): number {
  if (a.sira !== b.sira) return a.sira - b.sira
  if (a.baslik !== b.baslik) return a.baslik.localeCompare(b.baslik, 'tr')
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

function gunlukTekilSayacMi(metrik: string, tamEsik: number): boolean {
  const birim = metrikBilgisi(metrik)?.birim
  return (birim === 'adet' || birim === 'evet') && tamEsik <= 7
}

function enAzPlaniHesapla(
  hedef: Hedef,
  tamEsik: number,
  bronzEsik: number | null,
  mevcutDeger: number,
  bugunkuKatki: number,
  sonuc: Sonuc,
  kalanGunSayisi: number,
): HaftalikHedefPlani {
  const bugunOncesiDeger = Math.max(0, mevcutDeger - bugunkuKatki)
  const kalanTamMiktar = Math.max(0, tamEsik - mevcutDeger)
  const kalanBronzMiktar = bronzEsik !== null ? Math.max(0, bronzEsik - mevcutDeger) : null

  const bugunOnerilenKota =
    mevcutDeger >= tamEsik ? 0 : Math.ceil(Math.max(0, tamEsik - bugunOncesiDeger) / kalanGunSayisi)
  const bugunKalanKota =
    mevcutDeger >= tamEsik ? 0 : Math.max(0, Math.ceil(bugunOnerilenKota - bugunkuKatki))

  const bronzOnerilenKota =
    bronzEsik === null
      ? null
      : mevcutDeger >= bronzEsik
        ? 0
        : Math.ceil(Math.max(0, bronzEsik - bugunOncesiDeger) / kalanGunSayisi)

  const gunlukMakulTavan = gunlukTekilSayacMi(hedef.metrik, tamEsik)
    ? 1
    : (tamEsik / 7) * HAFTALIK_KRITIK_HIZ_CARPANI

  const kritikGun =
    kalanTamMiktar > 0 &&
    (kalanGunSayisi <= 1 || kalanTamMiktar > (kalanGunSayisi - 1) * gunlukMakulTavan)

  const durum: HaftalikKotaDurumu =
    mevcutDeger >= tamEsik ? 'tamamlandi' : kritikGun ? 'kritik' : 'yolunda'

  return {
    hedefId: hedef.id,
    baslik: hedef.baslik,
    metrik: hedef.metrik,
    birim: metrikBirimEtiketi(hedef.metrik),
    yon: hedef.yon,
    arkaplandaGoster: hedef.arkaplandaGoster,
    mevcutDeger,
    bugunkuKatki,
    tamEsik,
    bronzEsik,
    sonuc,
    kalanGunSayisi,
    kalanTamMiktar,
    kalanBronzMiktar,
    bugunOnerilenKota,
    bugunKalanKota,
    bronzOnerilenKota,
    kalanGuvenliButce: null,
    gunlukTavanButce: null,
    kritikGun,
    durum,
  }
}

function enCokPlaniHesapla(
  hedef: Hedef,
  tamEsik: number,
  bronzEsik: number | null,
  mevcutDeger: number,
  bugunkuKatki: number,
  sonuc: Sonuc,
  kalanGunSayisi: number,
): HaftalikHedefPlani {
  const bugunOncesiDeger = Math.max(0, mevcutDeger - bugunkuKatki)
  const limitAsildi = mevcutDeger > tamEsik
  const kalanGuvenliButce = Math.max(0, tamEsik - mevcutDeger)
  const kalanBronzMiktar = bronzEsik !== null ? Math.max(0, bronzEsik - mevcutDeger) : null

  const gunlukTavanButce = limitAsildi
    ? 0
    : Math.floor(Math.max(0, tamEsik - bugunOncesiDeger) / kalanGunSayisi)
  const bugunKalanKota = limitAsildi ? 0 : Math.max(0, Math.floor(gunlukTavanButce - bugunkuKatki))

  const bronzOnerilenKota =
    bronzEsik === null
      ? null
      : mevcutDeger > bronzEsik
        ? 0
        : Math.floor(Math.max(0, bronzEsik - bugunOncesiDeger) / kalanGunSayisi)

  const normalGunlukPay = tamEsik / 7
  const kritikGun =
    !limitAsildi &&
    tamEsik > 0 &&
    (kalanGuvenliButce <= tamEsik * HAFTALIK_DUSUK_BUTCE_ORANI ||
      gunlukTavanButce <= normalGunlukPay * 0.5 ||
      bugunkuKatki > gunlukTavanButce)

  const durum: HaftalikKotaDurumu = limitAsildi
    ? 'limit_asildi'
    : kalanGunSayisi === 1 && sonuc === 'tam' && !kritikGun
      ? 'tamamlandi'
      : kritikGun
        ? 'kritik'
        : 'yolunda'

  return {
    hedefId: hedef.id,
    baslik: hedef.baslik,
    metrik: hedef.metrik,
    birim: metrikBirimEtiketi(hedef.metrik),
    yon: hedef.yon,
    arkaplandaGoster: hedef.arkaplandaGoster,
    mevcutDeger,
    bugunkuKatki,
    tamEsik,
    bronzEsik,
    sonuc,
    kalanGunSayisi,
    kalanTamMiktar: kalanGuvenliButce,
    kalanBronzMiktar,
    bugunOnerilenKota: gunlukTavanButce,
    bugunKalanKota,
    bronzOnerilenKota,
    kalanGuvenliButce,
    gunlukTavanButce,
    kritikGun,
    durum,
  }
}

/**
 * Aktif haftalık hedefler için Pazartesi–Pazar haftasındaki ilerlemeyi, bugün dahil kalan gün
 * sayısını, tam/bronz eşiğe ulaşmak veya bütçeyi korumak için günlük önerilen kotayı, haftalık
 * seri ivmesini ve kritik gün uyarılarını hesaplar.
 */
export function haftalikPlanHesapla(
  kaynak: Girdi | GirdiDizini,
  bugunGunu: GunAnahtari,
): HaftalikPlanOzeti {
  const dizin = dizinAl(kaynak)
  const pazartesi = haftaBaslangici(bugunGunu)
  const pazar = haftaSonu(pazartesi)
  const kalanGunSayisi = 8 - isoHaftaGunu(bugunGunu)

  const siraliHedefler = dizin.girdi.hedefler
    .filter((h) => h.periyot === 'haftalik')
    .sort(hedefSirala)

  const hedefler: HaftalikHedefPlani[] = []
  for (const hedef of siraliHedefler) {
    const surumler = dizin.surumlerHedefeGore.get(hedef.id) ?? []
    const surum = haftalikGecerliSurum(hedef, surumler, pazartesi, bugunGunu)
    if (surum === undefined) continue

    const haftaCozum = haftaDegerCozumu(hedef, pazartesi, dizin)
    const bugunCozum = gunDegerCozumu(hedef, bugunGunu, dizin)
    const sonuc = cozumDegerlendir(hedef.yon, surum, haftaCozum)
    const mevcutDeger = haftaCozum.deger ?? 0
    const bugunkuKatki = bugunCozum.deger ?? 0

    const plan =
      hedef.yon === 'en_az'
        ? enAzPlaniHesapla(
            hedef,
            surum.tamEsik,
            surum.bronzEsik,
            mevcutDeger,
            bugunkuKatki,
            sonuc,
            kalanGunSayisi,
          )
        : enCokPlaniHesapla(
            hedef,
            surum.tamEsik,
            surum.bronzEsik,
            mevcutDeger,
            bugunkuKatki,
            sonuc,
            kalanGunSayisi,
          )

    hedefler.push(plan)
  }

  const haftaZinciri = haftaZinciriHesapla(bugunGunu, dizin)
  const buHaftaHalkasi = haftaHalkasi(pazartesi, bugunGunu, dizin)
  const gecenHaftaHalkasi = haftaHalkasi(gunEkle(pazartesi, -7), bugunGunu, dizin)
  const kritikHedefSayisi = hedefler.filter((h) => h.kritikGun || h.durum === 'limit_asildi').length

  let seriIvmesi: HaftalikSeriIvmesi = 'notr'
  if (hedefler.length > 0) {
    if (kritikHedefSayisi > 0) {
      seriIvmesi = 'riskte'
    } else if (
      buHaftaHalkasi === 'tam' ||
      (haftaZinciri.uzunluk >= 2 && gecenHaftaHalkasi === 'tam')
    ) {
      seriIvmesi = 'yukseliste'
    } else if (haftaZinciri.uzunluk >= 1) {
      seriIvmesi = 'korunuyor'
    } else {
      seriIvmesi = 'baslangic'
    }
  }

  return {
    haftaBaslangici: pazartesi,
    haftaSonu: pazar,
    bugun: bugunGunu,
    kalanGunSayisi,
    haftaZinciri,
    seriIvmesi,
    kritikHedefSayisi,
    hedefler,
  }
}
