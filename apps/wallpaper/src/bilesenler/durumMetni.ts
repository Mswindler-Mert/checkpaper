import type { BaglantiHataNedeni } from '../veri/istemci.ts'

/** Son başarılı veri alımından bu yana geçen süreyi okunaklı Türkçe metne çevirir. */
export function gecenSureMetni(alindi: number, simdi: number): string {
  const dk = Math.max(0, Math.floor((simdi - alindi) / 60_000))
  if (dk < 1) return 'az önce'
  if (dk < 60) return `${dk} dk önce`
  const sa = Math.floor(dk / 60)
  const kalan = dk % 60
  return kalan === 0 ? `${sa} sa önce` : `${sa} sa ${kalan} dk önce`
}

/** Planlanan bir sonraki otomatik yenilemeye kalan süreyi Türkçe metne çevirir. */
export function sonrakiDenemeMetni(sonrakiDeneme: number | null, simdi: number): string | null {
  if (sonrakiDeneme === null || !Number.isFinite(sonrakiDeneme)) return null
  const kalanMs = sonrakiDeneme - simdi
  if (kalanMs <= 0) return 'birazdan tekrar denenecek'
  if (kalanMs < 60_000) return '1 dk içinde tekrar denenecek'
  return `${Math.ceil(kalanMs / 60_000)} dk sonra tekrar denenecek`
}

/** Bağlantı hatasının nedenine ve yerel önbellek durumuna göre ana başlığı üretir. */
export function baglantiHatasiBasligi(
  neden: BaglantiHataNedeni | null,
  onbellekVar: boolean,
): string {
  switch (neden) {
    case 'cevrimdisi':
      return onbellekVar
        ? 'İnternet bağlantısı yok — önbellekten gösteriliyor'
        : 'İnternet bağlantısı yok'
    case 'zaman_asimi':
      return onbellekVar ? 'Sunucu yanıt vermedi — son veri gösteriliyor' : 'Sunucu yanıt vermedi'
    case 'sunucu':
      return onbellekVar ? 'Sunucuya ulaşılamıyor — son veri gösteriliyor' : 'Sunucuya ulaşılamıyor'
    case 'ag':
    case null:
      return onbellekVar ? 'Bağlantı hatası — son veri gösteriliyor' : 'Bağlantı hatası'
  }
}
