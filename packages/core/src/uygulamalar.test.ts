import { describe, expect, it } from 'vitest'

import {
  IZINLI_UYGULAMALAR,
  UYGULAMA_AD_DESENI,
  izinliUygulamaMi,
  kanonikUygulama,
} from './uygulamalar.ts'

describe('izinli uygulamalar ve kanonik esleme (K2, A7)', () => {
  it('tum izinli uygulamalar veritabani regex kisitina uyar, tekildir ve alfabetik siralidir', () => {
    const sirali = [...IZINLI_UYGULAMALAR].sort()
    expect(IZINLI_UYGULAMALAR).toEqual(sirali)
    expect(new Set(IZINLI_UYGULAMALAR).size).toBe(IZINLI_UYGULAMALAR.length)

    for (const uygulama of IZINLI_UYGULAMALAR) {
      expect(UYGULAMA_AD_DESENI.test(uygulama)).toBe(true)
      expect(izinliUygulamaMi(uygulama)).toBe(true)
    }
    expect(izinliUygulamaMi('example.com')).toBe(false)
    expect(izinliUygulamaMi('mswindler-mert.github.io/Chess-Coach')).toBe(false)
  })

  it('Android paket adlarini ve izinli alan adlarini ayni kanonik ada indirger', () => {
    expect(kanonikUygulama('com.instagram.android')).toBe('instagram.com')
    expect(kanonikUygulama('instagram.com')).toBe('instagram.com')
    expect(kanonikUygulama('com.twitter.android')).toBe('x.com')
    expect(kanonikUygulama('x.com')).toBe('x.com')
    expect(kanonikUygulama('com.zhiliaoapp.musically')).toBe('tiktok.com')
    expect(kanonikUygulama('tiktok.com')).toBe('tiktok.com')
    expect(kanonikUygulama('com.google.android.youtube')).toBe('youtube.com')
    expect(kanonikUygulama('youtube.com')).toBe('youtube.com')
    expect(kanonikUygulama('chess-coach')).toBe('chess-coach')
    expect(kanonikUygulama('chess.com')).toBe('chess.com')
    expect(kanonikUygulama('lichess.org')).toBe('lichess.org')
    expect(kanonikUygulama('reddit.com')).toBe('reddit.com')
    expect(kanonikUygulama('twitch.tv')).toBe('twitch.tv')
  })

  it('null, undefined ve bos metinlerde null dondurur; buyuk harfi kucultur', () => {
    expect(kanonikUygulama(null)).toBeNull()
    expect(kanonikUygulama(undefined)).toBeNull()
    expect(kanonikUygulama('   ')).toBeNull()
    expect(kanonikUygulama('  Instagram.COM ')).toBe('instagram.com')
  })
})
