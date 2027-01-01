import type { Ders } from './ders.ts'
import type { GunAnahtari } from './gun.ts'

/** ISO-8601 hafta gunu: 1 = Pazartesi ... 7 = Pazar. */
export type IsoHaftaGunu = 1 | 2 | 3 | 4 | 5 | 6 | 7

export type Periyot = 'gunluk' | 'haftalik'
export type Yon = 'en_az' | 'en_cok'
export type Sonuc = 'tam' | 'bronz' | 'yok'
export type Halka = 'tam' | 'bronz' | 'kalkan' | 'yok' | 'notr'

export interface Ayarlar {
  gunBaslangici: string
  uyanikBaslangic: string
  uyanikBitis: string
  geceBaslangici: string
  saatDilimi: string
  /** Gece taşması kuralının ilk günü (bkz. `tasma.ts`); boşsa kural kapalıdır. */
  geceTasmasiBaslangic?: GunAnahtari | null | undefined
}

export const VARSAYILAN_AYARLAR: Readonly<Ayarlar> = Object.freeze({
  gunBaslangici: '04:00',
  uyanikBaslangic: '08:00',
  uyanikBitis: '24:00',
  geceBaslangici: '23:00',
  saatDilimi: 'Europe/Istanbul',
})

export const TUM_HAFTA_GUNLERI: readonly IsoHaftaGunu[] = Object.freeze([1, 2, 3, 4, 5, 6, 7])

export interface Hedef {
  id: string
  baslik: string
  metrik: string
  periyot: Periyot
  yon: Yon
  sira: number
  arkaplandaGoster: boolean
  bitisTarihi: GunAnahtari | null
}

export interface HedefSurumu {
  hedefId: string
  gecerliBaslangic: GunAnahtari
  tamEsik: number
  bronzEsik: number | null
  aktifGunler: readonly number[]
}

export interface ManuelIsaret {
  hedefId: string
  tarih: GunAnahtari
  deger: number
  not: string
}

export interface GunlukMetrik {
  tarih: GunAnahtari
  metrik: string
  kaynak: string
  deger: number
}

export type OturumKategorisi = 'ders' | 'satranc' | 'sosyal' | 'diger'

export interface Oturum {
  kategori: OturumKategorisi
  uygulama: string | null
  baslangicMs: number
  bitisMs: number
}

export interface Girdi {
  ayarlar: Ayarlar
  hedefler: readonly Hedef[]
  surumler: readonly HedefSurumu[]
  isaretler: readonly ManuelIsaret[]
  metrikler: readonly GunlukMetrik[]
  oturumlar?: readonly Oturum[]
  /** Yalnızca arkaplan doldurur; hedef, halka ve zincir hesabına girmez. */
  dersler?: readonly Ders[]
  dersKapasiteDk?: number
}
