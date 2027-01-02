import {
  gunAnahtari,
  gunEkle,
  haftaBaslangici,
  sonTarihCoz,
  type GecikmeNedeni,
  type GorevAyarlari,
  type GorevZorlugu,
  type GunAnahtari,
  type Yon,
} from '@checkpaper/core'

const TARIH_BICIMLEYICI = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  weekday: 'short',
})

const UZUN_TARIH = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'long',
  weekday: 'long',
})
const YILLI_TARIH = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

/** `"2 Ocak Cumartesi"`; `bugun` verilirse başka yılın günü `"25 Aralık 2025"` olur. */
export function uzunTarihMetni(gun: GunAnahtari, bugun?: GunAnahtari): string {
  const bicim = bugun && bugun.slice(0, 4) !== gun.slice(0, 4) ? YILLI_TARIH : UZUN_TARIH
  return bicim.format(new Date(`${gun}T12:00:00Z`))
}

/** `YYYY-MM-DD` anahtarını UTC öğle üstünden kısa Türkçe tarihe çevirir (ör. `"30 Ara Çar"`). */
export function tarihMetni(gun: GunAnahtari): string {
  const [yil, ay, gunNo] = gun.split('-').map(Number)
  if (!yil || !ay || !gunNo) return gun
  return TARIH_BICIMLEYICI.format(new Date(Date.UTC(yil, ay - 1, gunNo, 12, 0, 0)))
}

/** Planlanan günü bugün/yarın için yazıyla, diğer günler için kısa tarihle döndürür. */
export function kisaGunMetni(gun: GunAnahtari, bugun: GunAnahtari): string {
  if (gun === bugun) return 'Bugün'
  if (gun === gunEkle(bugun, 1)) return 'Yarın'
  return tarihMetni(gun)
}

/** Son tarih zamanını `"Son: bugün 23:59"`, `"Son: yarın 23:59"` veya `"Son: 30 Ara Çar 23:59"` yapar. */
export function sonTarihMetni(
  sonTarihMs: number,
  bugun: GunAnahtari,
  ayarlar: GorevAyarlari,
): string {
  const { saat } = sonTarihCoz(sonTarihMs, ayarlar.saatDilimi)
  const tarih = gunAnahtari(new Date(sonTarihMs), ayarlar.gunBaslangici, ayarlar.saatDilimi)
  const yarin = gunEkle(bugun, 1)
  const gunEtiketi = tarih === bugun ? 'bugün' : tarih === yarin ? 'yarın' : tarihMetni(tarih)
  return `Son: ${gunEtiketi} ${saat}`
}

/** Günlük satırda son tarih aynı günse yalnızca saati (`"Son: 23:59"`), değilse tam metni döndürür. */
export function kompaktSonTarihMetni(
  sonTarihMs: number,
  satirGunu: GunAnahtari,
  bugun: GunAnahtari,
  ayarlar: GorevAyarlari,
): string {
  const { saat } = sonTarihCoz(sonTarihMs, ayarlar.saatDilimi)
  const tarih = gunAnahtari(new Date(sonTarihMs), ayarlar.gunBaslangici, ayarlar.saatDilimi)
  if (tarih === satirGunu) return `Son: ${saat}`
  return sonTarihMetni(sonTarihMs, bugun, ayarlar)
}

/** Hedefin eşiği: `"150 dk"`, sınır hedefinde `"en çok 60 dk"`. */
export function esikMetni(yon: Yon, esik: number, birim: string): string {
  return `${yon === 'en_cok' ? 'en çok ' : ''}${esik.toLocaleString('tr-TR')} ${birim}`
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
