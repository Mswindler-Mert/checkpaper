import { dizinAl, haftaDegeri, type GirdiDizini } from './deger.ts'
import { esikDegerlendir } from './degerlendirme.ts'
import { gunEkle, haftaBaslangici, haftaSonu, type GunAnahtari } from './gun.ts'
import type { HamHalka } from './halka.ts'
import { gecerliSurum, hedefAktifMi, ilkGecerliBaslangic } from './surum.ts'
import type { Girdi, Hedef, HedefSurumu } from './tipler.ts'

/**
 * Bir haftalık hedefi hangi gündeki sürümüyle değerlendireceğimizi belirler (K6):
 * - İçinde bulunulan haftada `bugunGunu`
 * - Kapanmış haftalarda haftanın son günü (`pazar`)
 */
export function haftalikDegerlendirmeGunu(
  haftaPazartesi: GunAnahtari,
  bugunGunu: GunAnahtari,
): GunAnahtari {
  const buHafta = haftaBaslangici(bugunGunu)
  return haftaPazartesi === buHafta ? bugunGunu : haftaSonu(haftaPazartesi)
}

/** Haftalık hedefin ilgili haftada geçerli sürümünü döndürür; aktif değilse `undefined`. */
export function haftalikGecerliSurum(
  hedef: Hedef,
  surumler: readonly HedefSurumu[],
  haftaPazartesi: GunAnahtari,
  bugunGunu: GunAnahtari,
): HedefSurumu | undefined {
  const degerlendirmeGunu = haftalikDegerlendirmeGunu(haftaPazartesi, bugunGunu)
  const surum = gecerliSurum(surumler, degerlendirmeGunu)
  if (!hedefAktifMi(hedef, surum, degerlendirmeGunu)) return undefined
  return surum
}

/**
 * Verilen ISO haftasının (`haftaPazartesi`) tüm haftalık hedeflere göre halkasını hesaplar.
 *
 * K16 (Plan §9): Hafta ortasında (`ilkBaslangic > haftaPazartesi`) oluşturulan bir haftalık hedef
 * o ilk kısmi haftada tutturulursa değerlendirmeye katılır, tutturulmazsa (`'yok'`) nötr sayılır.
 */
export function haftaHalkasi(
  haftaPazartesi: GunAnahtari,
  bugunGunu: GunAnahtari,
  kaynak: Girdi | GirdiDizini,
): HamHalka {
  const dizin = dizinAl(kaynak)
  let aktifSayisi = 0
  let bronzVar = false

  for (const hedef of dizin.girdi.hedefler) {
    if (hedef.periyot !== 'haftalik') continue
    const surumler = dizin.surumlerHedefeGore.get(hedef.id) ?? []
    const surum = haftalikGecerliSurum(hedef, surumler, haftaPazartesi, bugunGunu)
    if (surum === undefined) continue

    const sonuc = esikDegerlendir(hedef.yon, surum, haftaDegeri(hedef, haftaPazartesi, dizin))
    const ilkBaslangic = ilkGecerliBaslangic(surumler)
    const kismiIlkHafta = ilkBaslangic !== undefined && ilkBaslangic > haftaPazartesi

    if (sonuc === 'yok' && kismiIlkHafta) {
      // Kısmi ilk haftada henüz tutturulamayan yeni hedef haftayı kırmaz.
      continue
    }

    aktifSayisi += 1
    if (sonuc === 'yok') return 'yok'
    if (sonuc === 'bronz') bronzVar = true
  }

  if (aktifSayisi === 0) return 'notr'
  return bronzVar ? 'bronz' : 'tam'
}

export interface HaftaZinciriSonucu {
  uzunluk: number
  buHaftaDahil: boolean
}

/**
 * Haftalık hedefler için kesintisiz hafta zincirini hesaplar (K10: M1'de kalkansız ve unvansız).
 * İçinde bulunulan hafta henüz `'yok'` durumundaysa zinciri kırmaz; `'tam'`/`'bronz'` ise geçici eklenir.
 */
export function haftaZinciriHesapla(
  bugunGunu: GunAnahtari,
  kaynak: Girdi | GirdiDizini,
): HaftaZinciriSonucu {
  const dizin = dizinAl(kaynak)
  const buHafta = haftaBaslangici(bugunGunu)

  let enErkenTarih: GunAnahtari | undefined
  for (const hedef of dizin.girdi.hedefler) {
    if (hedef.periyot !== 'haftalik') continue
    const ilk = ilkGecerliBaslangic(dizin.surumlerHedefeGore.get(hedef.id) ?? [])
    if (ilk !== undefined && ilk <= bugunGunu) {
      if (enErkenTarih === undefined || ilk < enErkenTarih) {
        enErkenTarih = ilk
      }
    }
  }

  if (enErkenTarih === undefined) {
    return { uzunluk: 0, buHaftaDahil: false }
  }

  let uzunluk = 0
  let buHaftaDahil = false
  for (let hafta = haftaBaslangici(enErkenTarih); hafta <= buHafta; hafta = gunEkle(hafta, 7)) {
    const halka = haftaHalkasi(hafta, bugunGunu, dizin)
    if (halka === 'notr') continue
    if (hafta === buHafta && halka === 'yok') continue

    if (halka === 'yok') {
      uzunluk = 0
      continue
    }

    uzunluk += 1
    if (hafta === buHafta) {
      buHaftaDahil = true
    }
  }

  return { uzunluk, buHaftaDahil }
}
