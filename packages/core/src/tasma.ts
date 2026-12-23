/**
 * Gece taşması: 04:00'ü kesintisiz geçen ders bloğu, başladığı mantıksal güne yazılır.
 *
 * Oturumlara gün etiketi yazılmaz; yalnızca günün **çalışma sınırı** o gece için kayar. `D` gününün
 * sınırı normalde `gunBaslangici`dir (04:00). Sınırdan önce başlayan ders, aralarında en çok
 * `TASMA_EN_COK_ARA_DK` boşluk olan derslerle sürüyorsa sınır bu zincirin sonuna, en geç
 * `TASMA_TAVANI`na kayar. `D-1`in çalışması bu anda biter, `D`ninki bu anda başlar: dakika kaybolmaz.
 *
 * - Bloğu yalnızca `ders` uzatır. `satranc` aynı sınırı kullanır ama tek başına uzatamaz.
 * - `sosyal`, `diger`, gece kuralı, adım ve uyku hep `gunBaslangici`ni kullanır.
 * - `ayarlar.geceTasmasiBaslangic` boşsa kural kapalıdır; doluysa yalnızca o gün ve sonrasının
 *   gecelerine uygulanır (geçmiş halkalar değişmez).
 *
 * Aynı algoritmanın iki karşılığı daha vardır: `android/.../GeceTasmasi.kt` ve Heatmap `heatmap/gun.py`.
 * Üçü de `tasma_vakalari.json` ile sınanır; kural değişirse üçü ve vaka dosyası birlikte değişir.
 */

import { bugun, duvarSaatiMs, gunBaslangiciDakika, gunEkle, type GunAnahtari } from './gun.ts'
import type { Ayarlar, Oturum, OturumKategorisi } from './tipler.ts'

/** İki ders arasında bloğu koparmayan en uzun boşluk (dakika, sınır dahil). */
export const TASMA_EN_COK_ARA_DK = 45
/** Çalışma sınırının kayabileceği en geç duvar saati. */
export const TASMA_TAVANI = '07:00'

const TASMA_EN_COK_ARA_SN = TASMA_EN_COK_ARA_DK * 60
const TASMA_TAVANI_DK = gunBaslangiciDakika(TASMA_TAVANI)

type TasmaAyarlari = Pick<Ayarlar, 'gunBaslangici' | 'saatDilimi' | 'geceTasmasiBaslangic'>

interface Aralik {
  baslangicMs: number
  bitisMs: number
}

/** Çalışma sınırını kullanan kategoriler; diğerleri hep `gunBaslangici`nde bölünür. */
export function tasmayaUyanKategori(kategori: OturumKategorisi): boolean {
  return kategori === 'ders' || kategori === 'satranc'
}

/** Kural `gun` gününün gecesinde (ertesi takvim gününün sınırında) geçerli mi? */
export function tasmaEtkinMi(gun: GunAnahtari, ayarlar: TasmaAyarlari): boolean {
  const baslangic = ayarlar.geceTasmasiBaslangic
  if (baslangic === null || baslangic === undefined || gun < baslangic) return false
  const sinirDk = gunBaslangiciDakika(ayarlar.gunBaslangici)
  // 00:00 = takvim günü isteyen kullanıcı; tavandan geç sınırda da kayacak yer yoktur.
  return sinirDk > 0 && sinirDk < TASMA_TAVANI_DK
}

/** Sıralı ve ayrık ders aralıkları (örtüşen ve bitişikler birleşik). */
function dersAraliklari(oturumlar: readonly Oturum[]): Aralik[] {
  const dersler: Aralik[] = []
  for (const o of oturumlar) {
    if (o.kategori !== 'ders') continue
    if (!Number.isFinite(o.baslangicMs) || !Number.isFinite(o.bitisMs)) continue
    if (o.bitisMs > o.baslangicMs) {
      dersler.push({ baslangicMs: o.baslangicMs, bitisMs: o.bitisMs })
    }
  }
  dersler.sort((a, b) => a.baslangicMs - b.baslangicMs)
  const birlesik: Aralik[] = []
  for (const d of dersler) {
    const son = birlesik.at(-1)
    if (son && d.baslangicMs <= son.bitisMs) son.bitisMs = Math.max(son.bitisMs, d.bitisMs)
    else birlesik.push(d)
  }
  return birlesik
}

/** Cihazlar arası milisaniye farkı sonucu değiştirmesin diye boşluk tam saniyeyle ölçülür. */
function araKisaMi(oncekiBitisMs: number, sonrakiBaslangicMs: number): boolean {
  const araSn = Math.round(sonrakiBaslangicMs / 1000) - Math.round(oncekiBitisMs / 1000)
  return araSn <= TASMA_EN_COK_ARA_SN
}

/**
 * `sinirMs`den önce başlamış derse kısa aralarla bağlanan zincirin sonu; öyle bir ders yoksa `null`.
 * `simdiMs` verilirse o andan sonrası yok sayılır.
 */
function zincirSonuMs(
  dersler: readonly Aralik[],
  sinirMs: number,
  simdiMs: number = Number.POSITIVE_INFINITY,
): number | null {
  // Sınırdan (ve şimdiden) önce başlayan son ders: ayrık aralıklarda bitişi de en geç olandır.
  let alt = 0
  let ust = dersler.length
  while (alt < ust) {
    const orta = (alt + ust) >>> 1
    if ((dersler[orta]?.baslangicMs ?? Number.POSITIVE_INFINITY) < sinirMs) alt = orta + 1
    else ust = orta
  }
  const ilk = dersler[alt - 1]
  if (!ilk || ilk.baslangicMs >= simdiMs) return null

  let sonMs = Math.min(ilk.bitisMs, simdiMs)
  for (let i = alt; i < dersler.length; i += 1) {
    const ders = dersler[i]
    if (!ders || ders.baslangicMs >= simdiMs || !araKisaMi(sonMs, ders.baslangicMs)) break
    sonMs = Math.min(ders.bitisMs, simdiMs)
  }
  return sonMs
}

export interface CalismaSinirlari {
  /** `gun` gününün çalışma başlangıcı = bir önceki günün çalışma bitişi (epoch ms). */
  sinirMs: (gun: GunAnahtari) => number
}

/** Oturumlardan, gün başına bir kez hesaplanıp saklanan çalışma sınırlarını üretir. */
export function calismaSinirlari(
  oturumlar: readonly Oturum[],
  ayarlar: TasmaAyarlari,
): CalismaSinirlari {
  const sinirDk = gunBaslangiciDakika(ayarlar.gunBaslangici)
  const dersler = dersAraliklari(oturumlar)
  const onbellek = new Map<GunAnahtari, number>()

  return {
    sinirMs(gun) {
      const kayitli = onbellek.get(gun)
      if (kayitli !== undefined) return kayitli
      const saatSiniri = duvarSaatiMs(gun, sinirDk, ayarlar.saatDilimi)
      let sonuc = saatSiniri
      if (tasmaEtkinMi(gunEkle(gun, -1), ayarlar)) {
        const son = zincirSonuMs(dersler, saatSiniri)
        if (son !== null && son > saatSiniri) {
          sonuc = Math.min(son, duvarSaatiMs(gun, TASMA_TAVANI_DK, ayarlar.saatDilimi))
        }
      }
      onbellek.set(gun, sonuc)
      return sonuc
    },
  }
}

/**
 * Ekranın gösterdiği ve manuel tiklerin yazıldığı gün. Saate göre yeni gün başlamış olsa da gece
 * bloğu sürerken (son dersin üzerinden en çok 45 dk geçmişken ve saat 07:00'den önceyken) dündür.
 */
export function aktifGun(
  simdi: Date,
  ayarlar: TasmaAyarlari,
  oturumlar: readonly Oturum[] = [],
): GunAnahtari {
  const saatGunu = bugun(simdi, ayarlar)
  const dun = gunEkle(saatGunu, -1)
  if (!tasmaEtkinMi(dun, ayarlar)) return saatGunu

  const simdiMs = simdi.getTime()
  if (simdiMs >= duvarSaatiMs(saatGunu, TASMA_TAVANI_DK, ayarlar.saatDilimi)) return saatGunu

  const sinirMs = duvarSaatiMs(
    saatGunu,
    gunBaslangiciDakika(ayarlar.gunBaslangici),
    ayarlar.saatDilimi,
  )
  const son = zincirSonuMs(dersAraliklari(oturumlar), sinirMs, simdiMs)
  return son !== null && araKisaMi(son, simdiMs) ? dun : saatGunu
}
