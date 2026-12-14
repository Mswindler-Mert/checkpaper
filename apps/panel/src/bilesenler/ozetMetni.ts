import type { HaftalikHedefOzeti, HaftalikGunlukHedefOzeti, HaftalikOzet } from '@checkpaper/core'

const AYLAR = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
] as const

/** Hafta kısaltmaları (pazartesiden başlar). */
export const GUN_HARFLERI = ['P', 'S', 'Ç', 'P', 'C', 'C', 'P'] as const

function parca(gun: string) {
  const [yil, ay, gunNo] = gun.split('-').map(Number) as [number, number, number]
  return { yil, ay, gunNo }
}

/** `2026-12-07`, `2026-12-13` -> `7–13 Aralık 2026`; ay/yıl değişirse ikisi de yazılır. */
export function haftaAraligiMetni(baslangic: string, bitis: string): string {
  const b = parca(baslangic)
  const s = parca(bitis)
  const ayAdi = (ay: number) => AYLAR[ay - 1] ?? ''
  if (b.yil === s.yil && b.ay === s.ay) {
    return `${b.gunNo}–${s.gunNo} ${ayAdi(s.ay)} ${s.yil}`
  }
  if (b.yil === s.yil) {
    return `${b.gunNo} ${ayAdi(b.ay)} – ${s.gunNo} ${ayAdi(s.ay)} ${s.yil}`
  }
  return `${b.gunNo} ${ayAdi(b.ay)} ${b.yil} – ${s.gunNo} ${ayAdi(s.ay)} ${s.yil}`
}

const sayi = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 1 })

export interface OzetSatiri {
  baslik: string
  /** Sağdaki kısa değer metni. */
  deger: string
  /** 0..1 arası dolu oran. */
  oran: number
  /** Tam sayılan oran (çubuğun koyu bölümü); bronz ayrıca açık renkle çizilir. */
  tamOrani: number
}

function gunlukSatiri(h: HaftalikGunlukHedefOzeti): OzetSatiri {
  const toplamGun = Math.max(1, h.gunSayisi)
  const deger =
    h.gunSayisi === 0
      ? 'henüz yok'
      : `${h.tamGun}/${h.gunSayisi} gün tam${h.bronzGun > 0 ? ` · ${h.bronzGun} bronz` : ''}`
  return {
    baslik: h.baslik,
    deger,
    oran: h.gunSayisi === 0 ? 0 : (h.tamGun + h.bronzGun) / toplamGun,
    tamOrani: h.gunSayisi === 0 ? 0 : h.tamGun / toplamGun,
  }
}

function haftalikSatiri(h: HaftalikHedefOzeti): OzetSatiri {
  const deger = h.deger ?? 0
  const oran = h.tamEsik > 0 ? Math.min(1, deger / h.tamEsik) : deger === 0 ? 1 : 0
  return {
    baslik: h.baslik,
    deger: `${sayi(deger)} / ${sayi(h.tamEsik)} ${h.birim}`,
    oran: h.yon === 'en_cok' ? (h.sonuc === 'yok' ? 0 : 1) : oran,
    tamOrani: h.sonuc === 'tam' ? 1 : 0,
  }
}

/** Tüm hedef satırları (haftalık hedefler önce); `sinir` verilirse ilk `sinir` tanesi. */
export function ozetSatirlari(ozet: HaftalikOzet, sinir = Number.POSITIVE_INFINITY): OzetSatiri[] {
  return [
    ...ozet.haftalikHedefler.map(haftalikSatiri),
    ...ozet.gunlukHedefler.map(gunlukSatiri),
  ].slice(0, sinir)
}

export interface OzetSatirPlani {
  satirlar: OzetSatiri[]
  /** Sığmayıp özet satırına toplanan hedef sayısı (`+N hedef`). */
  fazla: number
  /** `fazla > 0` ise `+N hedef` özet satırı; yoksa `null`. */
  fazlaMetni: string | null
}

/**
 * Kartta gösterilecek satırlar: en çok `enCok` yuva vardır. Hedefler sığmazsa son yuva `+N hedef` özet
 * satırına ayrılır (N = gizlenen hedef sayısı), böylece hiçbir satır alttan taşmaz.
 */
export function ozetSatirPlani(ozet: HaftalikOzet, enCok: number): OzetSatirPlani {
  const hepsi = ozetSatirlari(ozet)
  if (hepsi.length <= enCok) return { satirlar: hepsi, fazla: 0, fazlaMetni: null }
  const goster = Math.max(0, enCok - 1)
  const fazla = hepsi.length - goster
  return { satirlar: hepsi.slice(0, goster), fazla, fazlaMetni: `+${fazla} hedef` }
}

export function ozetBasligi(ozet: HaftalikOzet): string {
  return ozet.suHaftaMi ? 'Bu hafta' : 'Haftalık özet'
}

export function zincirMetni(ozet: HaftalikOzet): string {
  return `${ozet.zincirUzunlugu} gün`
}
