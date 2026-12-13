/**
 * Buluta adıyla gidebilecek izinli uygulamaların (`checkpaper.izinli_uygulamalar`) tek kaynağı
 * ve paket adı <-> alan adı kanonik eşlemesi (CLAUDE.md §4, MIMARI_RAPORU A7).
 */

export const UYGULAMA_AD_DESENI = /^[a-z0-9._-]{1,100}$/

/**
 * Veritabanındaki `checkpaper.izinli_uygulamalar` tablosuyla birebir aynı (alfabetik sıralı) liste.
 * Yeni bir uygulama eklendiğinde hem M2+ migration'ı hem bu liste birlikte güncellenir.
 */
export const IZINLI_UYGULAMALAR = Object.freeze([
  'chess-coach',
  'chess.com',
  'com.google.android.youtube',
  'com.instagram.android',
  'com.twitter.android',
  'com.zhiliaoapp.musically',
  'instagram.com',
  'lichess.org',
  'reddit.com',
  'tiktok.com',
  'twitch.tv',
  'x.com',
  'youtube.com',
] as const)

export type IzinliUygulama = (typeof IZINLI_UYGULAMALAR)[number]

const IZINLI_KUME: ReadonlySet<string> = new Set<string>(IZINLI_UYGULAMALAR)

/** Android paket adlarını ve web tanımlayıcılarını tek bir kanonik uygulama adına indirger. */
const KANONIK_ESLEME: Readonly<Record<IzinliUygulama, string>> = Object.freeze({
  'chess-coach': 'chess-coach',
  'chess.com': 'chess.com',
  'com.google.android.youtube': 'youtube.com',
  'com.instagram.android': 'instagram.com',
  'com.twitter.android': 'x.com',
  'com.zhiliaoapp.musically': 'tiktok.com',
  'instagram.com': 'instagram.com',
  'lichess.org': 'lichess.org',
  'reddit.com': 'reddit.com',
  'tiktok.com': 'tiktok.com',
  'twitch.tv': 'twitch.tv',
  'x.com': 'x.com',
  'youtube.com': 'youtube.com',
})

/**
 * Kanonik uygulama adının Android paket adı (ör. `instagram.com` -> `com.instagram.android`);
 * Android karşılığı olmayan uygulamalar için `null`.
 */
export function androidPaketAdi(kanonik: string | null | undefined): string | null {
  if (kanonik === null || kanonik === undefined) return null
  const temiz = kanonik.trim().toLowerCase()
  for (const uygulama of IZINLI_UYGULAMALAR) {
    if (uygulama.startsWith('com.') && KANONIK_ESLEME[uygulama] === temiz) return uygulama
  }
  return null
}

/** Verilen uygulama adının `checkpaper.izinli_uygulamalar` listesinde olup olmadığını döndürür. */
export function izinliUygulamaMi(uygulama: string): uygulama is IzinliUygulama {
  return IZINLI_KUME.has(uygulama)
}

/**
 * Paket adını veya alan adını kanonik uygulama adına çevirir
 * (ör. `com.instagram.android` -> `instagram.com`, `com.twitter.android` -> `x.com`).
 */
export function kanonikUygulama(uygulama: string | null | undefined): string | null {
  if (uygulama === null || uygulama === undefined) return null
  const temiz = uygulama.trim().toLowerCase()
  if (temiz === '') return null
  if (izinliUygulamaMi(temiz)) {
    return KANONIK_ESLEME[temiz]
  }
  return temiz
}
