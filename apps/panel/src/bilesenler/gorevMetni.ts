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

/** "Bu hafta" gün başlığı üretir (`"Pzt 28 Ara"` veya bugün ise `"Bugün · Paz 27 Ara"`). */
export function haftaGunuBasligi(gun: GunAnahtari, bugun: GunAnahtari): string {
  const [yil, ay, gunNo] = gun.split('-').map(Number)
  if (!yil || !ay || !gunNo) return gun === bugun ? `Bugün · ${gun}` : gun

  const parcalar = TARIH_BICIMLEYICI.formatToParts(new Date(Date.UTC(yil, ay - 1, gunNo, 12, 0, 0)))
  const parcaBul = (tip: Intl.DateTimeFormatPartTypes) =>
    parcalar.find((p) => p.type === tip)?.value ?? ''
  const etiket = `${parcaBul('weekday')} ${parcaBul('day')} ${parcaBul('month')}`.trim()
  return gun === bugun ? `Bugün · ${etiket}` : etiket
}

/** Planlanan günü bugün/yarın için yazıyla, diğer günler için kısa tarihle döndürür. */
export function kisaGunMetni(gun: GunAnahtari, bugun: GunAnahtari): string {
  if (gun === bugun) return 'Bugün'
  if (gun === gunEkle(bugun, 1)) return 'Yarın'
  return tarihMetni(gun)
}

/** Son tarih zamanını `"Son: bugün 23:59"`, `"Son: yarın 23:59"` veya `"Son: 30 Ara Çar 23:59"` yapar. */
export function sonTarihMetni(sonTarihMs: number, bugun: GunAnahtari, saatDilimi: string): string {
  const { tarih, saat } = sonTarihCoz(sonTarihMs, saatDilimi)
  const yarin = gunEkle(bugun, 1)
  const gunEtiketi = tarih === bugun ? 'bugün' : tarih === yarin ? 'yarın' : tarihMetni(tarih)
  return `Son: ${gunEtiketi} ${saat}`
}

/** Günlük satırda son tarih aynı günse yalnızca saati (`"Son: 23:59"`), değilse tam metni döndürür. */
export function kompaktSonTarihMetni(
  sonTarihMs: number,
  satirGunu: GunAnahtari,
  bugun: GunAnahtari,
  saatDilimi: string,
): string {
  const { tarih, saat } = sonTarihCoz(sonTarihMs, saatDilimi)
  if (tarih === satirGunu) return `Son: ${saat}`
  return sonTarihMetni(sonTarihMs, bugun, saatDilimi)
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
