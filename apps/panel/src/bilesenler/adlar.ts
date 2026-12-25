import { metrikBilgisi } from '@checkpaper/core'

/** Veritabanı anahtarlarının (`ders_dk`, `oturum_yazma`…) ekranda gösterilen Türkçe karşılıkları. */

export function metrikAdi(metrik: string): string {
  return metrikBilgisi(metrik)?.etiket ?? 'Özel metrik'
}

const CIHAZ_TURU_ADLARI: Readonly<Record<string, string>> = {
  lively: 'Lively arkaplan',
  android: 'Android yardımcı',
  heatmap: 'Heatmap',
}

export function cihazTuruAdi(tur: string): string {
  return CIHAZ_TURU_ADLARI[tur] ?? 'Diğer cihaz'
}

const KAPSAM_ADLARI: Readonly<Record<string, string>> = {
  okuma: 'okuma',
  oturum_yazma: 'oturum gönderme',
  metrik_yazma: 'günlük değer gönderme',
}

export function kapsamMetni(kapsam: readonly string[]): string {
  if (kapsam.length === 0) return '—'
  return kapsam.map((k) => KAPSAM_ADLARI[k] ?? 'diğer').join(', ')
}
