import { cozumDegerlendir, dizinAl, gunDegerCozumu, haftaDegerCozumu } from './deger.ts'
import type { GirdiDizini } from './deger.ts'
import { gunAraligi, gunEkle, haftaBaslangici, haftaSonu, type GunAnahtari } from './gun.ts'
import { gunHalkasi, type HamHalka } from './halka.ts'
import { haftalikGecerliSurum } from './hafta.ts'
import { kilometreTasi, type KilometreUnvani } from './kilometre.ts'
import { metrikBirimEtiketi } from './metrikler.ts'
import { gecerliSurum, hedefAktifMi, ilkGecerliBaslangic } from './surum.ts'
import type { Girdi, Halka, Sonuc, Yon } from './tipler.ts'
import { zincirHesapla } from './zincir.ts'

export interface HaftalikOzetGunu {
  gun: GunAnahtari
  /** `null`: gün henüz gelmedi. Bugün halkasızsa `'yok'` döner (gün sürüyor, zinciri kırmaz). */
  halka: Halka | null
  /**
   * Henüz kapanmamış bugün ve halkası yok (`halka === 'yok'`): gün sürüyor, başarısız sayılmaz.
   * Kart bu günü "boş" (kırmızı) yerine "devam ediyor" olarak çizer.
   */
  devam: boolean
}

export interface HaftalikGunlukHedefOzeti {
  hedefId: string
  baslik: string
  birim: string
  yon: Yon
  /** Değerlendirilen (kapanmış) aktif gün sayısı. */
  gunSayisi: number
  tamGun: number
  bronzGun: number
  /** Verisi olan günlerin toplamı; hiç veri yoksa `undefined`. */
  toplam: number | undefined
}

export interface HaftalikHedefOzeti {
  hedefId: string
  baslik: string
  birim: string
  yon: Yon
  deger: number | undefined
  tamEsik: number
  bronzEsik: number | null
  sonuc: Sonuc
}

export interface HaftalikOzet {
  haftaBaslangici: GunAnahtari
  haftaSonu: GunAnahtari
  /** Hafta şu anki haftaysa `true` (özet henüz tamamlanmamıştır). */
  suHaftaMi: boolean
  gunler: HaftalikOzetGunu[]
  tam: number
  bronz: number
  kalkan: number
  bos: number
  /** Haftanın son değerlendirilen gününe kadarki günlük zincir. */
  zincirUzunlugu: number
  kalkanHakki: number
  unvan: KilometreUnvani
  gunlukHedefler: HaftalikGunlukHedefOzeti[]
  haftalikHedefler: HaftalikHedefOzeti[]
}

/**
 * Bir ISO haftasının paylaşılabilir özetini hesaplar (M6 haftalık özet kartı). `durumOzeti` ile aynı
 * kuralları kullanır; yeni bir kural eklemez.
 *
 * `haftaPazartesi` verilen günün haftasının pazartesisine çekilir. Gelecek günler `halka: null` döner.
 */
export function haftalikOzetHesapla(
  girdi: Girdi | GirdiDizini,
  haftaGunu: GunAnahtari,
  bugunGunu: GunAnahtari,
): HaftalikOzet {
  const dizin = dizinAl(girdi)
  const pazartesi = haftaBaslangici(haftaGunu)
  const pazar = haftaSonu(pazartesi)
  const sonGun = pazar < bugunGunu ? pazar : bugunGunu

  // Zincir: `durumOzeti` ile aynı halka dizisi, haftanın son değerlendirilen gününe kadar.
  let enErken: GunAnahtari | undefined
  for (const hedef of dizin.girdi.hedefler) {
    if (hedef.periyot !== 'gunluk') continue
    const ilk = ilkGecerliBaslangic(dizin.surumlerHedefeGore.get(hedef.id) ?? [])
    if (ilk !== undefined && (enErken === undefined || ilk < enErken)) enErken = ilk
  }
  const dizi: Array<readonly [GunAnahtari, HamHalka]> = []
  if (enErken !== undefined && enErken <= sonGun) {
    for (const gun of gunAraligi(enErken, sonGun)) dizi.push([gun, gunHalkasi(gun, dizin)])
  }
  const zincir = zincirHesapla(dizi, bugunGunu)

  const gunler: HaftalikOzetGunu[] = []
  let tam = 0
  let bronz = 0
  let kalkan = 0
  let bos = 0
  for (const gun of gunAraligi(pazartesi, pazar)) {
    if (gun > bugunGunu) {
      gunler.push({ gun, halka: null, devam: false })
      continue
    }
    const halka = zincir.gunDurumlari.get(gun) ?? 'notr'
    const devam = gun === bugunGunu && halka === 'yok'
    gunler.push({ gun, halka, devam })
    if (devam) continue
    if (halka === 'tam') tam += 1
    else if (halka === 'bronz') bronz += 1
    else if (halka === 'kalkan') kalkan += 1
    else if (halka === 'yok') bos += 1
  }

  const gunlukHedefler: HaftalikGunlukHedefOzeti[] = []
  for (const hedef of [...dizin.girdi.hedefler].sort((a, b) => a.sira - b.sira)) {
    if (hedef.periyot !== 'gunluk') continue
    const surumler = dizin.surumlerHedefeGore.get(hedef.id) ?? []
    let gunSayisi = 0
    let tamGun = 0
    let bronzGun = 0
    let toplam: number | undefined
    let aktifGoruldu = false
    for (const gun of gunAraligi(pazartesi, sonGun)) {
      const surum = gecerliSurum(surumler, gun)
      if (!hedefAktifMi(hedef, surum, gun)) continue
      aktifGoruldu = true
      const cozum = gunDegerCozumu(hedef, gun, dizin)
      if (cozum.deger !== undefined) toplam = (toplam ?? 0) + cozum.deger
      // Sürmekte olan bugün sayıma girmez (günü kapanmadı); değeri toplama yine dahildir.
      if (gun === bugunGunu) continue
      gunSayisi += 1
      const sonuc = cozumDegerlendir(hedef.yon, surum, cozum)
      if (sonuc === 'tam') tamGun += 1
      else if (sonuc === 'bronz') bronzGun += 1
    }
    if (!aktifGoruldu) continue
    gunlukHedefler.push({
      hedefId: hedef.id,
      baslik: hedef.baslik,
      birim: metrikBirimEtiketi(hedef.metrik),
      yon: hedef.yon,
      gunSayisi,
      tamGun,
      bronzGun,
      toplam,
    })
  }

  const haftalikHedefler: HaftalikHedefOzeti[] = []
  for (const hedef of [...dizin.girdi.hedefler].sort((a, b) => a.sira - b.sira)) {
    if (hedef.periyot !== 'haftalik') continue
    const surum = haftalikGecerliSurum(
      hedef,
      dizin.surumlerHedefeGore.get(hedef.id) ?? [],
      pazartesi,
      bugunGunu,
    )
    if (surum === undefined) continue
    const cozum = haftaDegerCozumu(hedef, pazartesi, dizin)
    haftalikHedefler.push({
      hedefId: hedef.id,
      baslik: hedef.baslik,
      birim: metrikBirimEtiketi(hedef.metrik),
      yon: hedef.yon,
      deger: cozum.deger,
      tamEsik: surum.tamEsik,
      bronzEsik: surum.bronzEsik,
      sonuc: cozumDegerlendir(hedef.yon, surum, cozum),
    })
  }

  return {
    haftaBaslangici: pazartesi,
    haftaSonu: pazar,
    suHaftaMi: haftaBaslangici(bugunGunu) === pazartesi,
    gunler,
    tam,
    bronz,
    kalkan,
    bos,
    zincirUzunlugu: zincir.uzunluk,
    kalkanHakki: zincir.hak,
    unvan: kilometreTasi(zincir.uzunluk).unvan,
    gunlukHedefler,
    haftalikHedefler,
  }
}

/** Bir önceki haftanın herhangi bir günü (haftalar arası gezinme için). */
export function oncekiHaftaGunu(gun: GunAnahtari): GunAnahtari {
  return gunEkle(haftaBaslangici(gun), -7)
}
