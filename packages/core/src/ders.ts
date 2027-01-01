/**
 * Dersler: sınavı ya da teslimi olan dersler, konuları ve kalan çalışma süresi. Hedeflerden ve
 * görevlerden ayrıdır; zincir, halka ve kalkana etkisi yoktur.
 *
 * Bütün tarih hesapları `gun.ts` yardımcılarından geçer; tüm fonksiyonlar saftır.
 */

import { gunAnahtari, gunFarki } from './gun.ts'

export type DersTuru = 'sinav' | 'teslim'
/** Yalnız testi geçilen konu biter; anlatılan konunun süresinin yarısı kalmış sayılır. */
export type KonuDurumu = 'baslamadi' | 'anlatildi' | 'bitti'

export interface DersKonusu {
  id: string
  kod: string
  ad: string
  sira: number
  tahminiDk: number | null
  durum: KonuDurumu
  zayif: boolean
}

export interface Ders {
  id: string
  kod: string
  ad: string
  tur: DersTuru
  tarihMs: number | null
  kapsamBelli: boolean
  konular: readonly DersKonusu[]
}

export const VARSAYILAN_DERS_KAPASITE_DK = 360
export const DERS_KAPASITE_EN_AZ_DK = 30
export const DERS_KAPASITE_EN_COK_DK = 960

const VARSAYILAN_KONU_DK = 60
/** Sınava saatler kala "günde gereken" değeri sonsuza gitmesin diye en kısa süre (gün). */
const EN_KISA_SURE_GUN = 0.25
/** Günlük kapasitenin bu oranı aşılınca pay kalmamış sayılır. */
const SIKISIK_ORANI = 0.92
const GUN_MS = 86_400_000

const KALAN_ORANI: Readonly<Record<KonuDurumu, number>> = {
  baslamadi: 1,
  anlatildi: 0.5,
  bitti: 0,
}

export interface KonuKalani {
  konu: DersKonusu
  kalanDk: number
}

export interface DersOzeti {
  ders: Ders
  /** Renk sırası: sınavı geçen dersler düşse de dersin rengi değişmez. */
  renkSirasi: number
  kalanGun: number | null
  /** Konu listesi yoksa `null`: uydurma bir "0 saat" gösterilmez. */
  kalanDk: number | null
  toplamDk: number
  bitenKonu: number
  konuSayisi: number
  ortalamaDk: number | null
  /** Süreye göre ağırlıklı ilerleme (0-1). */
  oran: number
  /** Süresi yazılmamış konu varsa `true`: kalan süre tahminidir. */
  tahminiEksik: boolean
  /** Bitmemiş konular: önce yarım kalanlar, sonra `sira`. */
  siradakiler: KonuKalani[]
}

export type DersTemposu = 'yetisiyor' | 'sikisik' | 'yetismiyor'

export interface DerslerOzeti {
  /** Tarihi geçmemiş dersler, tarihe göre; tarihsizler sonda. */
  aktif: DersOzeti[]
  gecmis: DersOzeti[]
  toplamKalanDk: number
  /** Konu listesi olmadığı için toplama girmeyen ders sayısı. */
  belirsizSayisi: number
  /** En yakın tarihin takvim günündeki bütün dersler birlikte. */
  ilkGun: { tarihMs: number; kalanGun: number; dersSayisi: number; kalanDk: number } | null
  /** Hiçbir tarihi kaçırmamak için bugünden itibaren günde gereken süre. */
  gundeGerekenDk: number
  kapasiteDk: number
  tempo: DersTemposu
  simdiCalis: { ders: Ders; renkSirasi: number; konu: DersKonusu; kalanDk: number } | null
}

function metinKarsilastir(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

function dersKarsilastir(a: Ders, b: Ders): number {
  const at = a.tarihMs ?? Number.POSITIVE_INFINITY
  const bt = b.tarihMs ?? Number.POSITIVE_INFINITY
  return at === bt ? metinKarsilastir(a.kod, b.kod) : at - bt
}

/** Dakikayı en çok bir ondalıklı saat sayısına çevirir ("13,3"). */
export function saatSayisi(dakika: number): string {
  return (dakika / 60).toLocaleString('tr-TR', { maximumFractionDigits: 1 })
}

/** Konuları `sira`, sonra kod sırasına dizer (girdi değişmez). */
export function konulariSirala(konular: readonly DersKonusu[]): DersKonusu[] {
  return [...konular].sort((a, b) => a.sira - b.sira || metinKarsilastir(a.kod, b.kod))
}

function dersOzeti(ders: Ders, renkSirasi: number, simdiMs: number, saatDilimi: string): DersOzeti {
  const konular = konulariSirala(ders.konular)
  const bilinen = konular.flatMap((k) => (k.tahminiDk === null ? [] : [k.tahminiDk]))
  const varsayilanDk =
    bilinen.length > 0 ? bilinen.reduce((t, d) => t + d, 0) / bilinen.length : VARSAYILAN_KONU_DK

  const olculen = konular.map((konu) => {
    const toplam = konu.tahminiDk ?? varsayilanDk
    return { konu, toplam, kalanDk: toplam * KALAN_ORANI[konu.durum] }
  })
  const toplamDk = olculen.reduce((t, o) => t + o.toplam, 0)
  const kalanDk = olculen.reduce((t, o) => t + o.kalanDk, 0)
  const bitmemis = olculen.filter((o) => o.konu.durum !== 'bitti')
  const gun = (ms: number) => gunAnahtari(new Date(ms), '00:00', saatDilimi)

  return {
    ders,
    renkSirasi,
    kalanGun: ders.tarihMs === null ? null : gunFarki(gun(simdiMs), gun(ders.tarihMs)),
    kalanDk: konular.length === 0 ? null : kalanDk,
    toplamDk,
    bitenKonu: konular.length - bitmemis.length,
    konuSayisi: konular.length,
    ortalamaDk: konular.length === 0 ? null : toplamDk / konular.length,
    oran: toplamDk === 0 ? 0 : 1 - kalanDk / toplamDk,
    tahminiEksik: bilinen.length < konular.length,
    siradakiler: [
      ...bitmemis.filter((o) => o.konu.durum === 'anlatildi'),
      ...bitmemis.filter((o) => o.konu.durum === 'baslamadi'),
    ].map(({ konu, kalanDk: kalan }) => ({ konu, kalanDk: kalan })),
  }
}

/**
 * Her tarih için "o tarihe kadar bitmesi gereken toplam / kalan gün" hesaplanır ve en büyüğü alınır:
 * ilk haftadaki yığılma, son sınava düz bölünerek gizlenmez.
 */
function gundeGereken(aktif: readonly DersOzeti[], simdiMs: number): number {
  let birikenDk = 0
  let enCok = 0
  for (const o of aktif) {
    if (o.ders.tarihMs === null) break
    birikenDk += o.kalanDk ?? 0
    const gun = Math.max(EN_KISA_SURE_GUN, (o.ders.tarihMs - simdiMs) / GUN_MS)
    enCok = Math.max(enCok, birikenDk / gun)
  }
  return enCok
}

export function derslerOzeti(
  dersler: readonly Ders[],
  simdiMs: number,
  saatDilimi: string,
  kapasiteDk: number = VARSAYILAN_DERS_KAPASITE_DK,
): DerslerOzeti {
  const ozetler = [...dersler]
    .sort(dersKarsilastir)
    .map((ders, i) => dersOzeti(ders, i, simdiMs, saatDilimi))
  const gectiMi = (o: DersOzeti) => o.ders.tarihMs !== null && o.ders.tarihMs <= simdiMs
  const aktif = ozetler.filter((o) => !gectiMi(o))

  const ilk = aktif.find((o) => o.ders.tarihMs !== null)
  const ilkGundekiler = ilk ? aktif.filter((o) => o.kalanGun === ilk.kalanGun) : []
  const kalanTopla = (liste: readonly DersOzeti[]) =>
    liste.reduce((t, o) => t + (o.kalanDk ?? 0), 0)

  // En yakın günün derslerinden kalanı en çok olan; o gün bittiyse sıradaki bitmemiş ders.
  const aday =
    ilkGundekiler
      .filter((o) => o.siradakiler.length > 0)
      .sort((a, b) => (b.kalanDk ?? 0) - (a.kalanDk ?? 0))[0] ??
    aktif.find((o) => o.siradakiler.length > 0)
  const ilkKonu = aday?.siradakiler[0]

  const gundeGerekenDk = gundeGereken(aktif, simdiMs)
  return {
    aktif,
    gecmis: ozetler.filter(gectiMi),
    toplamKalanDk: kalanTopla(aktif),
    belirsizSayisi: aktif.filter((o) => o.kalanDk === null).length,
    ilkGun:
      ilk && ilk.ders.tarihMs !== null && ilk.kalanGun !== null
        ? {
            tarihMs: ilk.ders.tarihMs,
            kalanGun: ilk.kalanGun,
            dersSayisi: ilkGundekiler.length,
            kalanDk: kalanTopla(ilkGundekiler),
          }
        : null,
    gundeGerekenDk,
    kapasiteDk,
    tempo:
      gundeGerekenDk > kapasiteDk
        ? 'yetismiyor'
        : gundeGerekenDk > kapasiteDk * SIKISIK_ORANI
          ? 'sikisik'
          : 'yetisiyor',
    simdiCalis:
      aday && ilkKonu
        ? {
            ders: aday.ders,
            renkSirasi: aday.renkSirasi,
            konu: ilkKonu.konu,
            kalanDk: ilkKonu.kalanDk,
          }
        : null,
  }
}
