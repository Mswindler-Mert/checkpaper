import {
  gunEkle,
  haftaBaslangici,
  sonTarihCoz,
  type GecikmeNedeni,
  type GorevZorlugu,
  type GunAnahtari,
} from '@checkpaper/core'

const TARIH_BICIMLEYICI = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  weekday: 'short',
})

/** `YYYY-MM-DD` anahtarını UTC öğle üstünden kısa Türkçe tarihe çevirir (ör. `"30 Ara Çar"`). */
export function tarihMetni(gun: GunAnahtari): string {
  const [yil, ay, gunNo] = gun.split('-').map(Number)
  if (!yil || !ay || !gunNo) return gun
  return TARIH_BICIMLEYICI.format(new Date(Date.UTC(yil, ay - 1, gunNo, 12, 0, 0)))
}

/** Son tarih zamanını `"Son: bugün 23:59"`, `"Son: yarın 23:59"` veya `"Son: 30 Ara Çar 23:59"` yapar. */
export function sonTarihMetni(sonTarihMs: number, bugun: GunAnahtari, saatDilimi: string): string {
  const { tarih, saat } = sonTarihCoz(sonTarihMs, saatDilimi)
  const yarin = gunEkle(bugun, 1)
  const gunEtiketi = tarih === bugun ? 'bugün' : tarih === yarin ? 'yarın' : tarihMetni(tarih)
  return `Son: ${gunEtiketi} ${saat}`
}

/** Dakikayı kısa Türkçe süreye çevirir (`"45 dk"`, `"2 sa"`, `"2 sa 30 dk"`). */
export function sureMetni(dakika: number): string {
  const yuvarli = Math.max(0, Math.round(dakika))
  if (yuvarli < 60) return `${yuvarli} dk`
  const saat = Math.floor(yuvarli / 60)
  const kalan = yuvarli % 60
  if (kalan === 0) return `${saat} sa`
  return `${saat} sa ${kalan} dk`
}

/** Haftalık planlanan görevin okunur hafta etiketini döndürür. */
export function haftaPlanMetni(hafta: GunAnahtari, bugun: GunAnahtari): string {
  const buHafta = haftaBaslangici(bugun)
  if (hafta === buHafta) return 'bu hafta'
  if (hafta === gunEkle(buHafta, 7)) return 'gelecek hafta'
  return `${tarihMetni(hafta)} haftası`
}

const GECIKME_ETIKETLERI: Readonly<Record<GecikmeNedeni, string>> = {
  son_tarih: 'Süresi geçti',
  gun: 'Günü geçti',
  hafta: 'Haftası geçti',
}

export function gecikmeMetni(neden: GecikmeNedeni): string {
  return GECIKME_ETIKETLERI[neden]
}

const ZORLUK_ETIKETLERI: Readonly<Record<GorevZorlugu, string>> = {
  kolay: 'Kolay',
  orta: 'Orta',
  zor: 'Zor',
}

export function zorlukMetni(zorluk: GorevZorlugu): string {
  return ZORLUK_ETIKETLERI[zorluk]
}
