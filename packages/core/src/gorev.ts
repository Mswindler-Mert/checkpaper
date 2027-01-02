/**
 * Görevler (tek seferlik işler): hedeflerden ayrıdır; zincir, halka ve kalkana etkisi yoktur.
 *
 * Bütün tarih hesapları `gun.ts` ve `saat.ts` yardımcılarından geçer; tüm fonksiyonlar saftır ve
 * girdilerini değiştirmez.
 */

import {
  duvarSaatiMs,
  gecerliGunMu,
  gunAnahtari,
  gunAraligi,
  gunPenceresiMs,
  haftaBaslangici,
  haftaSonu,
  isoHaftaGunu,
  yerelDakika,
  type GunAnahtari,
} from './gun.ts'
import { saatDakika } from './saat.ts'
import type { Ayarlar } from './tipler.ts'

export type GorevZorlugu = 'kolay' | 'orta' | 'zor'
export type GorevTekrari = 'gunluk' | 'haftalik'

export interface Gorev {
  id: string
  baslik: string
  isAdi: string
  aciklama: string
  gun: GunAnahtari | null
  hafta: GunAnahtari | null
  sonTarihMs: number | null
  tahminiDk: number | null
  zorluk: GorevZorlugu | null
  tekrar: GorevTekrari | null
  yapildiMs: number | null
  olusturulduMs: number
}

export type GorevGirdisi = Pick<
  Gorev,
  | 'baslik'
  | 'isAdi'
  | 'aciklama'
  | 'gun'
  | 'hafta'
  | 'sonTarihMs'
  | 'tahminiDk'
  | 'zorluk'
  | 'tekrar'
>

export interface GorevOzeti {
  acik: { gorev: Gorev; geciken: boolean }[]
  bugunBiten: number
  bugunToplam: number
}

export type GorevBolumu = 'geciken' | 'bugun' | 'hafta' | 'sonra' | 'biten'
export type GecikmeNedeni = 'son_tarih' | 'gun' | 'hafta'
export type GorevAyarlari = Pick<Ayarlar, 'gunBaslangici' | 'saatDilimi'>

export interface IsIlerlemesi {
  biten: number
  toplam: number
}

export interface HaftaGunu {
  gun: GunAnahtari
  gorevler: Gorev[]
}

export interface HaftaGorunumu {
  gunler: HaftaGunu[]
  gunsuz: Gorev[]
}

export interface IsGrubu {
  anahtar: string
  ad: string
  gorevler: Gorev[]
  biten: number
  toplam: number
}

const BASLIK_EN_COK = 120
const IS_ADI_EN_COK = 60
const ACIKLAMA_EN_COK = 4000
const TAHMINI_EN_AZ_DK = 1
const TAHMINI_EN_COK_DK = 6000

/** Görev girdisini doğrular; geçerliyse `null`, değilse Türkçe hata cümlesi döndürür. */
export function gorevDogrula(girdi: GorevGirdisi): string | null {
  const baslik = girdi.baslik.trim()
  if (baslik.length === 0) {
    return 'Görev başlığı boş olamaz.'
  }
  if (baslik.length > BASLIK_EN_COK) {
    return `Görev başlığı en çok ${BASLIK_EN_COK} karakter olabilir.`
  }

  const isAdi = girdi.isAdi.trim()
  if (isAdi.length > IS_ADI_EN_COK) {
    return `İş adı en çok ${IS_ADI_EN_COK} karakter olabilir.`
  }

  const aciklama = girdi.aciklama.trim()
  if (aciklama.length > ACIKLAMA_EN_COK) {
    return `Açıklama en çok ${ACIKLAMA_EN_COK} karakter olabilir.`
  }

  if (girdi.gun !== null && girdi.hafta !== null) {
    return 'Görev aynı anda hem güne hem haftaya planlanamaz.'
  }
  if (girdi.gun !== null && !gecerliGunMu(girdi.gun)) {
    return 'Planlanan gün geçerli bir tarih olmalıdır.'
  }
  if (girdi.hafta !== null) {
    if (!gecerliGunMu(girdi.hafta)) {
      return 'Planlanan hafta geçerli bir tarih olmalıdır.'
    }
    if (isoHaftaGunu(girdi.hafta) !== 1) {
      return 'Planlanan hafta pazartesi günü olmalıdır.'
    }
  }

  if (girdi.sonTarihMs !== null && !Number.isFinite(girdi.sonTarihMs)) {
    return 'Son tarih geçerli bir zaman olmalıdır.'
  }

  if (girdi.tahminiDk !== null) {
    if (
      !Number.isInteger(girdi.tahminiDk) ||
      girdi.tahminiDk < TAHMINI_EN_AZ_DK ||
      girdi.tahminiDk > TAHMINI_EN_COK_DK
    ) {
      return 'Tahmini süre 1 ile 6000 dakika arasında tam sayı olmalıdır.'
    }
  }

  if (
    girdi.zorluk !== null &&
    girdi.zorluk !== 'kolay' &&
    girdi.zorluk !== 'orta' &&
    girdi.zorluk !== 'zor'
  ) {
    return 'Zorluk yalnızca kolay, orta veya zor olabilir.'
  }

  if (girdi.tekrar !== null && girdi.tekrar !== 'gunluk' && girdi.tekrar !== 'haftalik') {
    return 'Tekrar yalnızca günlük veya haftalık olabilir.'
  }

  if (girdi.tekrar !== null) {
    if (girdi.gun === null && girdi.hafta === null && girdi.sonTarihMs === null) {
      return 'Tekrarlayan görev için gün, hafta veya son tarih seçilmelidir.'
    }
    if (girdi.tekrar === 'gunluk' && girdi.hafta !== null) {
      return 'Haftaya planlanan görev her gün tekrarlanamaz.'
    }
  }

  return null
}

function planGecikmeNedeni(
  gorev: Gorev,
  bugun: GunAnahtari,
  simdiMs: number,
): GecikmeNedeni | null {
  if (gorev.sonTarihMs !== null && simdiMs >= gorev.sonTarihMs) return 'son_tarih'
  if (gorev.gun !== null && gorev.gun < bugun) return 'gun'
  if (gorev.hafta !== null && gorev.hafta < haftaBaslangici(bugun)) return 'hafta'
  return null
}

/** Bitmemiş bir görevin gecikme nedenini döndürür; bitmiş veya gecikmemişse `null`. */
export function gecikmeNedeni(gorev: Gorev, bugun: GunAnahtari, simdi: Date): GecikmeNedeni | null {
  const simdiMs = simdi.getTime()
  if (Number.isNaN(simdiMs)) {
    throw new RangeError('Geçersiz zaman')
  }
  if (gorev.yapildiMs !== null) return null
  return planGecikmeNedeni(gorev, bugun, simdiMs)
}

function planBolumu(
  gorev: Gorev,
  bugun: GunAnahtari,
  buHaftaBas: GunAnahtari,
  buHaftaSon: GunAnahtari,
  sonTarihGunu: GunAnahtari | null,
): 'bugun' | 'hafta' | 'sonra' {
  if (gorev.gun === bugun || (sonTarihGunu !== null && sonTarihGunu <= bugun)) {
    return 'bugun'
  }
  if (
    gorev.hafta === buHaftaBas ||
    (gorev.gun !== null && gorev.gun <= buHaftaSon) ||
    (sonTarihGunu !== null && sonTarihGunu <= buHaftaSon)
  ) {
    return 'hafta'
  }
  return 'sonra'
}

/** Görevin şu anki güne göre hangi bölümde gösterileceğini belirler. */
export function gorevBolumu(
  gorev: Gorev,
  bugun: GunAnahtari,
  simdi: Date,
  ayarlar: GorevAyarlari,
): GorevBolumu {
  const simdiMs = simdi.getTime()
  if (Number.isNaN(simdiMs)) {
    throw new RangeError('Geçersiz zaman')
  }
  const buHaftaBas = haftaBaslangici(bugun)
  const buHaftaSon = haftaSonu(bugun)
  const sonTarihGunu =
    gorev.sonTarihMs === null
      ? null
      : gunAnahtari(new Date(gorev.sonTarihMs), ayarlar.gunBaslangici, ayarlar.saatDilimi)

  if (gorev.yapildiMs === null) {
    if (planGecikmeNedeni(gorev, bugun, simdiMs) !== null) return 'geciken'
    return planBolumu(gorev, bugun, buHaftaBas, buHaftaSon, sonTarihGunu)
  }

  const yapildiGunu = gunAnahtari(
    new Date(gorev.yapildiMs),
    ayarlar.gunBaslangici,
    ayarlar.saatDilimi,
  )

  if (gorev.gun === null && gorev.hafta === null && gorev.sonTarihMs === null) {
    return yapildiGunu < buHaftaBas ? 'biten' : 'sonra'
  }

  if (planGecikmeNedeni(gorev, bugun, simdiMs) === null) {
    return planBolumu(gorev, bugun, buHaftaBas, buHaftaSon, sonTarihGunu)
  }

  // Son tarihi bugün olup saati geçmiş bitmiş görev gün sonuna dek 'bugun'da kalır.
  if (sonTarihGunu === bugun) return 'bugun'

  if (yapildiGunu >= bugun) return 'bugun'
  if (yapildiGunu >= buHaftaBas) return 'hafta'
  return 'biten'
}

function siraZamaniMs(gorev: Gorev, ayarlar: GorevAyarlari): number {
  let enErken = Number.POSITIVE_INFINITY
  if (gorev.sonTarihMs !== null) {
    enErken = Math.min(enErken, gorev.sonTarihMs)
  }
  if (gorev.gun !== null) {
    enErken = Math.min(enErken, gunPenceresiMs(gorev.gun, ayarlar).bitisMs - 1)
  }
  if (gorev.hafta !== null) {
    enErken = Math.min(enErken, gunPenceresiMs(haftaSonu(gorev.hafta), ayarlar).bitisMs - 1)
  }
  return enErken
}

function idKarsilastir(a: string, b: string): number {
  if (a < b) return -1
  if (a > b) return 1
  return 0
}

function zamanOnbellegiOlustur(ayarlar: GorevAyarlari): (gorev: Gorev) => number {
  const zamanlar = new Map<Gorev, number>()
  return (gorev: Gorev): number => {
    const kayitli = zamanlar.get(gorev)
    if (kayitli !== undefined) return kayitli
    const deger = siraZamaniMs(gorev, ayarlar)
    zamanlar.set(gorev, deger)
    return deger
  }
}

function zamanKarsilastir(a: Gorev, b: Gorev, zamanAl: (gorev: Gorev) => number): number {
  const zA = zamanAl(a)
  const zB = zamanAl(b)
  if (zA !== zB) return zA < zB ? -1 : 1
  if (a.olusturulduMs !== b.olusturulduMs) return a.olusturulduMs - b.olusturulduMs
  return idKarsilastir(a.id, b.id)
}

function normalKarsilastir(a: Gorev, b: Gorev, zamanAl: (gorev: Gorev) => number): number {
  const aBitti = a.yapildiMs !== null ? 1 : 0
  const bBitti = b.yapildiMs !== null ? 1 : 0
  if (aBitti !== bBitti) return aBitti - bBitti
  return zamanKarsilastir(a, b, zamanAl)
}

/** Görevleri bölümlerine ayırır ve her bölümü kendi sıralama kuralına göre sıralar. */
export function gorevleriGrupla(
  gorevler: readonly Gorev[],
  bugun: GunAnahtari,
  simdi: Date,
  ayarlar: GorevAyarlari,
): Record<GorevBolumu, Gorev[]> {
  const gruplar: Record<GorevBolumu, Gorev[]> = {
    geciken: [],
    bugun: [],
    hafta: [],
    sonra: [],
    biten: [],
  }

  for (const gorev of gorevler) {
    gruplar[gorevBolumu(gorev, bugun, simdi, ayarlar)].push(gorev)
  }

  const zamanAl = zamanOnbellegiOlustur(ayarlar)
  const sirala = (a: Gorev, b: Gorev): number => normalKarsilastir(a, b, zamanAl)

  gruplar.geciken.sort(sirala)
  gruplar.bugun.sort(sirala)
  gruplar.hafta.sort(sirala)
  gruplar.sonra.sort(sirala)
  gruplar.biten.sort((a, b) => {
    const aMs = a.yapildiMs ?? 0
    const bMs = b.yapildiMs ?? 0
    if (aMs !== bMs) return bMs - aMs
    if (a.olusturulduMs !== b.olusturulduMs) return a.olusturulduMs - b.olusturulduMs
    return idKarsilastir(a.id, b.id)
  })

  return gruplar
}

/** Duvar kağıdı için geciken ve bugünkü görevlerin özetini döndürür. */
export function gorevOzeti(
  gorevler: readonly Gorev[],
  bugun: GunAnahtari,
  simdi: Date,
  ayarlar: GorevAyarlari,
): GorevOzeti {
  if (Number.isNaN(simdi.getTime())) {
    throw new RangeError('Geçersiz zaman')
  }

  const gruplar = gorevleriGrupla(gorevler, bugun, simdi, ayarlar)
  const acik: { gorev: Gorev; geciken: boolean }[] = []

  for (const gorev of gruplar.geciken) {
    acik.push({ gorev, geciken: true })
  }

  let bugunBiten = 0
  for (const gorev of gruplar.bugun) {
    if (gorev.yapildiMs === null) {
      acik.push({ gorev, geciken: false })
    } else {
      bugunBiten += 1
    }
  }

  return {
    acik,
    bugunBiten,
    bugunToplam: acik.length + bugunBiten,
  }
}

function haftaIcindeMi(
  tarih: GunAnahtari | null,
  bas: GunAnahtari,
  son: GunAnahtari,
): tarih is GunAnahtari {
  return tarih !== null && tarih >= bas && tarih <= son
}

function haftaYeri(
  gorev: Gorev,
  bugun: GunAnahtari,
  buHaftaBas: GunAnahtari,
  buHaftaSon: GunAnahtari,
  simdi: Date,
  ayarlar: GorevAyarlari,
): GunAnahtari | 'gunsuz' | null {
  if (haftaIcindeMi(gorev.gun, buHaftaBas, buHaftaSon)) {
    return gorev.gun
  }

  const sonTarihGunu =
    gorev.sonTarihMs === null
      ? null
      : gunAnahtari(new Date(gorev.sonTarihMs), ayarlar.gunBaslangici, ayarlar.saatDilimi)

  if (gorev.gun === null && haftaIcindeMi(sonTarihGunu, buHaftaBas, buHaftaSon)) {
    return sonTarihGunu
  }

  if (gorev.hafta === buHaftaBas) {
    return 'gunsuz'
  }

  if (haftaIcindeMi(sonTarihGunu, buHaftaBas, buHaftaSon)) {
    return sonTarihGunu
  }

  const bolum = gorevBolumu(gorev, bugun, simdi, ayarlar)
  if (bolum === 'bugun') {
    return bugun
  }
  if (bolum === 'hafta' && gorev.yapildiMs !== null) {
    const yapildiGunu = gunAnahtari(
      new Date(gorev.yapildiMs),
      ayarlar.gunBaslangici,
      ayarlar.saatDilimi,
    )
    if (haftaIcindeMi(yapildiGunu, buHaftaBas, buHaftaSon)) {
      return yapildiGunu
    }
  }
  return null
}

/**
 * `bugun`ün içinde bulunduğu ISO haftasının (pazartesi..pazar) görünümünü kurar.
 *
 * Her görev en çok bir yerde yer alır; `gunler` yalnızca görevi olan günleri pazartesiden pazara
 * sıralar, `gunsuz` ise bu haftaya planlanmış ve günü/bu haftada son tarihi olmayanları taşır.
 */
export function haftaGorunumu(
  gorevler: readonly Gorev[],
  bugun: GunAnahtari,
  simdi: Date,
  ayarlar: GorevAyarlari,
): HaftaGorunumu {
  if (Number.isNaN(simdi.getTime())) {
    throw new RangeError('Geçersiz zaman')
  }

  const buHaftaBas = haftaBaslangici(bugun)
  const buHaftaSon = haftaSonu(bugun)
  const gunHaritasi = new Map<GunAnahtari, Gorev[]>()
  const gunsuz: Gorev[] = []

  for (const gorev of gorevler) {
    const yer = haftaYeri(gorev, bugun, buHaftaBas, buHaftaSon, simdi, ayarlar)
    if (yer === null) continue
    if (yer === 'gunsuz') {
      gunsuz.push(gorev)
      continue
    }
    const liste = gunHaritasi.get(yer)
    if (liste) {
      liste.push(gorev)
    } else {
      gunHaritasi.set(yer, [gorev])
    }
  }

  const zamanAl = zamanOnbellegiOlustur(ayarlar)
  const sirala = (a: Gorev, b: Gorev): number => normalKarsilastir(a, b, zamanAl)

  const gunler: HaftaGunu[] = []
  for (const gun of gunAraligi(buHaftaBas, buHaftaSon)) {
    const liste = gunHaritasi.get(gun)
    if (!liste) continue
    liste.sort(sirala)
    gunler.push({ gun, gorevler: liste })
  }

  gunsuz.sort(sirala)
  return { gunler, gunsuz }
}

/**
 * Boş olmayan iş adına sahip görevleri iş bazında gruplar.
 *
 * Grup içi kısımlar kronolojik sırada kalır (bitenler sona atılmaz, tarihsizler sondadır);
 * gruplar bitmemiş kısmı olanlar önce ve en erken bitmemiş kısma göre, hepsi bitmişler sonda,
 * eşitlikte Türkçe ada göre sıralanır.
 */
export function islereGoreGrupla(gorevler: readonly Gorev[], ayarlar: GorevAyarlari): IsGrubu[] {
  const gruplar = new Map<string, { adGorevi: Gorev; gorevler: Gorev[]; biten: number }>()

  for (const gorev of gorevler) {
    const anahtar = isAnahtari(gorev.isAdi)
    if (anahtar === '') continue

    const mevcut = gruplar.get(anahtar)
    if (!mevcut) {
      gruplar.set(anahtar, {
        adGorevi: gorev,
        gorevler: [gorev],
        biten: gorev.yapildiMs !== null ? 1 : 0,
      })
      continue
    }

    mevcut.gorevler.push(gorev)
    if (gorev.yapildiMs !== null) {
      mevcut.biten += 1
    }
    if (
      gorev.olusturulduMs < mevcut.adGorevi.olusturulduMs ||
      (gorev.olusturulduMs === mevcut.adGorevi.olusturulduMs &&
        idKarsilastir(gorev.id, mevcut.adGorevi.id) < 0)
    ) {
      mevcut.adGorevi = gorev
    }
  }

  const zamanAl = zamanOnbellegiOlustur(ayarlar)
  const kisimSirala = (a: Gorev, b: Gorev): number => zamanKarsilastir(a, b, zamanAl)

  const araListe: { grup: IsGrubu; enErkenBitmemisMs: number }[] = []

  for (const [anahtar, veri] of gruplar) {
    veri.gorevler.sort(kisimSirala)

    let enErkenBitmemisMs = Number.POSITIVE_INFINITY
    for (const gorev of veri.gorevler) {
      if (gorev.yapildiMs === null) {
        enErkenBitmemisMs = zamanAl(gorev)
        break
      }
    }

    araListe.push({
      grup: {
        anahtar,
        ad: veri.adGorevi.isAdi.trim(),
        gorevler: veri.gorevler,
        biten: veri.biten,
        toplam: veri.gorevler.length,
      },
      enErkenBitmemisMs,
    })
  }

  araListe.sort((a, b) => {
    const aTamam = a.grup.biten === a.grup.toplam ? 1 : 0
    const bTamam = b.grup.biten === b.grup.toplam ? 1 : 0
    if (aTamam !== bTamam) return aTamam - bTamam

    if (a.enErkenBitmemisMs !== b.enErkenBitmemisMs) {
      return a.enErkenBitmemisMs < b.enErkenBitmemisMs ? -1 : 1
    }

    const adFarki = a.grup.ad.localeCompare(b.grup.ad, 'tr')
    if (adFarki !== 0) return adFarki
    return idKarsilastir(a.grup.anahtar, b.grup.anahtar)
  })

  return araListe.map((x) => x.grup)
}

/** İş adını karşılaştırma anahtarına indirger (`trim` + `tr-TR` küçük harf; boşsa `''`). */
export function isAnahtari(isAdi: string): string {
  return isAdi.trim().toLocaleLowerCase('tr-TR')
}

/** Boş olmayan iş adlarına göre biten/toplam görev sayılarını hesaplar. */
export function isIlerlemeleri(gorevler: readonly Gorev[]): Map<string, IsIlerlemesi> {
  const sonuc = new Map<string, IsIlerlemesi>()
  for (const gorev of gorevler) {
    const anahtar = isAnahtari(gorev.isAdi)
    if (anahtar === '') continue
    const mevcut = sonuc.get(anahtar) ?? { biten: 0, toplam: 0 }
    sonuc.set(anahtar, {
      biten: mevcut.biten + (gorev.yapildiMs !== null ? 1 : 0),
      toplam: mevcut.toplam + 1,
    })
  }
  return sonuc
}

/** Bitmemiş görevlerin tahmini süre (dakika) toplamını döndürür. */
export function kalanDakika(gorevler: readonly Gorev[]): number {
  let toplam = 0
  for (const gorev of gorevler) {
    if (gorev.yapildiMs === null && gorev.tahminiDk !== null) {
      toplam += gorev.tahminiDk
    }
  }
  return toplam
}

/** Takvim tarihi (`YYYY-MM-DD`) ve duvar saatini (`HH:MM`, 00:00-23:59) epoch ms'ye çevirir. */
export function sonTarihYap(tarih: GunAnahtari, saat: string, saatDilimi: string): number {
  const dakika = saatDakika(saat)
  return duvarSaatiMs(tarih, dakika, saatDilimi)
}

/** Epoch ms'yi saat dilimindeki takvim günü ve `HH:MM` duvar saatine çözer (`sonTarihYap` tersi). */
export function sonTarihCoz(ms: number, saatDilimi: string): { tarih: GunAnahtari; saat: string } {
  if (!Number.isFinite(ms)) {
    throw new RangeError('Geçersiz zaman')
  }
  const zaman = new Date(ms)
  const tarih = gunAnahtari(zaman, '00:00', saatDilimi)
  const toplamDk = yerelDakika(zaman, saatDilimi)
  const saatHane = String(Math.floor(toplamDk / 60)).padStart(2, '0')
  const dkHane = String(toplamDk % 60).padStart(2, '0')
  return { tarih, saat: `${saatHane}:${dkHane}` }
}
