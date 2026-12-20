import {
  dizinOlustur,
  haftalikPlanHesapla,
  hayatEloHesapla,
  korelasyonAnaliziHesapla,
  uykuDuzenliligiHesapla,
  type Girdi,
  type GunAnahtari,
  type HaftalikHedefPlani,
  type HaftalikPlanOzeti,
  type HaftalikSeriIvmesi,
  type HayatEloGunKaydi,
  type HayatEloSonucu,
  type HayatEloUnvani,
  type KorelasyonAnaliziSonucu,
  type UykuDuzenliligiSonucu,
} from '@checkpaper/core'

export const ELO_UNVAN_ETIKETLERI: Record<HayatEloUnvani, string> = {
  Baslangic: 'Başlangıç',
  Duzenli: 'Düzenli',
  Odakli: 'Odaklı',
  Usta: 'Usta',
  Efsane: 'Efsane',
}

export const HAFTALIK_IVME_ETIKETLERI: Record<HaftalikSeriIvmesi, string> = {
  yukseliste: 'Yükselişte',
  korunuyor: 'Seri korunuyor',
  riskte: 'Kritik eşik',
  baslangic: 'Yeni seri',
  notr: 'Haftalık hedef yok',
}

export type DegisimTonu = 'pozitif' | 'negatif' | 'notr'

export function eloUnvanEtiketi(unvan: HayatEloUnvani): string {
  return ELO_UNVAN_ETIKETLERI[unvan]
}

export function haftalikIvmeEtiketi(ivme: HaftalikSeriIvmesi): string {
  return HAFTALIK_IVME_ETIKETLERI[ivme]
}

export function degisimMetni(deger: number): string {
  if (deger > 0) return `+${deger}`
  return String(deger)
}

export function degisimTonu(deger: number): DegisimTonu {
  if (deger > 0) return 'pozitif'
  if (deger < 0) return 'negatif'
  return 'notr'
}

export interface EloGrafikSecenekleri {
  sonGun?: number
  genislik?: number
  yukseklik?: number
  dolgu?: number
}

export interface EloGrafikNoktasi {
  tarih: GunAnahtari
  elo: number
  x: number
  y: number
}

export interface EloGrafikVerisi {
  genislik: number
  yukseklik: number
  minElo: number
  maxElo: number
  gunSayisi: number
  ilkTarih: GunAnahtari
  sonTarih: GunAnahtari
  noktalar: EloGrafikNoktasi[]
  cizgi: string
  alan: string
}

/**
 * Hayat ELO zaman serisinden SVG polyline/polygon koordinatlarını üretir.
 * Çizgi grafiği için en az 2 gün gerekir; azsa `null` döner.
 */
export function eloGrafikVerisi(
  seri: readonly HayatEloGunKaydi[],
  secenek: EloGrafikSecenekleri = {},
): EloGrafikVerisi | null {
  const sonGun = Math.max(2, Math.floor(secenek.sonGun ?? 30))
  const genislik = secenek.genislik ?? 320
  const yukseklik = secenek.yukseklik ?? 84
  const dolgu = secenek.dolgu ?? 8

  const sonNoktalar = seri.slice(-sonGun)
  if (sonNoktalar.length < 2) return null

  const elolar = sonNoktalar.map((k) => k.elo)
  const minElo = Math.min(...elolar) - 10
  const maxElo = Math.max(...elolar) + 10
  const aralik = Math.max(1, maxElo - minElo)
  const yatayAralik = genislik - dolgu * 2
  const dikeyAralik = yukseklik - dolgu * 2

  const noktalar: EloGrafikNoktasi[] = sonNoktalar.map((kayit, indeks) => {
    const x = dolgu + (indeks / Math.max(1, sonNoktalar.length - 1)) * yatayAralik
    const y = yukseklik - dolgu - ((kayit.elo - minElo) / aralik) * dikeyAralik
    return { tarih: kayit.tarih, elo: kayit.elo, x, y }
  })

  const cizgi = noktalar.map((n) => `${n.x.toFixed(1)},${n.y.toFixed(1)}`).join(' ')
  const ilkX = dolgu.toFixed(1)
  const sonX = (genislik - dolgu).toFixed(1)
  const tabanY = (yukseklik - dolgu).toFixed(1)
  const alan = `${ilkX},${tabanY} ${cizgi} ${sonX},${tabanY}`

  return {
    genislik,
    yukseklik,
    minElo,
    maxElo,
    gunSayisi: sonNoktalar.length,
    ilkTarih: sonNoktalar[0]!.tarih,
    sonTarih: sonNoktalar.at(-1)!.tarih,
    noktalar,
    cizgi,
    alan,
  }
}

export type HaftalikKartTonu = 'limit_asildi' | 'kritik' | 'tamamlandi' | 'normal'

export interface HaftalikHedefSatiri {
  hedefId: string
  baslik: string
  ilerlemeMetni: string
  kotaEtiketi: string
  kotaDegeri: string
  kotaEkMetni: string | null
  rozet: string | null
  ton: HaftalikKartTonu
}

/** Haftalık hedef planı satırını arayüze uygun metin ve durum tonuna çevirir. */
export function haftalikHedefSatiri(hedef: HaftalikHedefPlani): HaftalikHedefSatiri {
  const ilerlemeMetni = `${Math.round(hedef.mevcutDeger)} / ${hedef.tamEsik} ${hedef.birim}`
  const ton: HaftalikKartTonu =
    hedef.durum === 'limit_asildi'
      ? 'limit_asildi'
      : hedef.kritikGun
        ? 'kritik'
        : hedef.durum === 'tamamlandi'
          ? 'tamamlandi'
          : 'normal'

  const rozet =
    ton === 'limit_asildi'
      ? 'Haftalık limit aşıldı'
      : ton === 'kritik'
        ? 'Kritik gün'
        : ton === 'tamamlandi'
          ? 'Tamamlandı'
          : null

  if (hedef.yon === 'en_az') {
    return {
      hedefId: hedef.hedefId,
      baslik: hedef.baslik,
      ilerlemeMetni,
      kotaEtiketi: 'Bugün önerilen kota:',
      kotaDegeri: `${hedef.bugunOnerilenKota} ${hedef.birim}`,
      kotaEkMetni:
        hedef.bugunkuKatki > 0 ? `(bugün kalan: ${hedef.bugunKalanKota} ${hedef.birim})` : null,
      rozet,
      ton,
    }
  }

  return {
    hedefId: hedef.hedefId,
    baslik: hedef.baslik,
    ilerlemeMetni,
    kotaEtiketi: 'Günlük güvenli tavan:',
    kotaDegeri: `${hedef.gunlukTavanButce ?? 0} ${hedef.birim}`,
    kotaEkMetni: `· Kalan bütçe: ${hedef.kalanGuvenliButce ?? 0} ${hedef.birim}`,
    rozet,
    ton,
  }
}

export interface UykuOzetMetinleri {
  duzenlilik: string
  ortalamaUyku: string
  borc: string
}

/** Uyku düzenliliği metriklerini özet kutucuk metinlerine dönüştürür. */
export function uykuOzetMetinleri(
  uyku: Pick<
    UykuDuzenliligiSonucu,
    'veriGunSayisi' | 'duzenlilikPuani' | 'ortalamaUykuDk' | 'son7GunBorcDk'
  >,
): UykuOzetMetinleri {
  return {
    duzenlilik: uyku.veriGunSayisi >= 2 ? `${uyku.duzenlilikPuani}/100` : '—',
    ortalamaUyku: uyku.ortalamaUykuDk !== null ? `${uyku.ortalamaUykuDk} dk` : '—',
    borc: `${uyku.son7GunBorcDk} dk`,
  }
}

export interface AnalizVerisi {
  elo: HayatEloSonucu
  plan: HaftalikPlanOzeti
  korelasyon: KorelasyonAnaliziSonucu
  uyku: UykuDuzenliligiSonucu
}

/** Tüm analiz motorlarını tek bir ön-indeksli `GirdiDizini` üzerinden çalıştırır. */
export function analizVerisiniHazirla(girdi: Girdi, bugun: GunAnahtari): AnalizVerisi {
  const dizin = dizinOlustur(girdi)
  return {
    elo: hayatEloHesapla(dizin, bugun),
    plan: haftalikPlanHesapla(dizin, bugun),
    korelasyon: korelasyonAnaliziHesapla(dizin),
    uyku: uykuDuzenliligiHesapla([], {
      bugun,
      saatDilimi: girdi.ayarlar.saatDilimi,
      gunlukMetrikler: girdi.metrikler,
    }),
  }
}
