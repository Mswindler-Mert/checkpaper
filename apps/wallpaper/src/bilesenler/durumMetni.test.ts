import { describe, expect, it } from 'vitest'

import { baglantiHatasiBasligi, gecenSureMetni, sonrakiDenemeMetni } from './durumMetni.ts'

describe('gecenSureMetni', () => {
  const baz = Date.parse('2026-12-20T12:00:00Z')

  it('1 dakikadan kısa ve negatif farklarda "az önce" döner', () => {
    expect(gecenSureMetni(baz, baz)).toBe('az önce')
    expect(gecenSureMetni(baz + 15_000, baz)).toBe('az önce')
    expect(gecenSureMetni(baz, baz + 59_999)).toBe('az önce')
  })

  it('1-59 dakika arasında dakika olarak yazar', () => {
    expect(gecenSureMetni(baz, baz + 60_000)).toBe('1 dk önce')
    expect(gecenSureMetni(baz, baz + 59 * 60_000 + 59_000)).toBe('59 dk önce')
  })

  it('60 dakika ve üzerinde tam saat ya da saat + dakika yazar', () => {
    expect(gecenSureMetni(baz, baz + 60 * 60_000)).toBe('1 sa önce')
    expect(gecenSureMetni(baz, baz + 120 * 60_000)).toBe('2 sa önce')
    expect(gecenSureMetni(baz, baz + 125 * 60_000)).toBe('2 sa 5 dk önce')
  })
})

describe('sonrakiDenemeMetni', () => {
  const simdi = 1_000_000

  it('null veya sonlu olmayan değerlerde null döner', () => {
    expect(sonrakiDenemeMetni(null, simdi)).toBeNull()
    expect(sonrakiDenemeMetni(Number.NaN, simdi)).toBeNull()
    expect(sonrakiDenemeMetni(Number.POSITIVE_INFINITY, simdi)).toBeNull()
  })

  it('geçmiş/anlık, 1 dakikadan kısa ve dakika bazlı kalan süreyi biçimler', () => {
    expect(sonrakiDenemeMetni(simdi, simdi)).toBe('birazdan tekrar denenecek')
    expect(sonrakiDenemeMetni(simdi - 5_000, simdi)).toBe('birazdan tekrar denenecek')
    expect(sonrakiDenemeMetni(simdi + 1, simdi)).toBe('1 dk içinde tekrar denenecek')
    expect(sonrakiDenemeMetni(simdi + 59_999, simdi)).toBe('1 dk içinde tekrar denenecek')
    expect(sonrakiDenemeMetni(simdi + 60_000, simdi)).toBe('1 dk sonra tekrar denenecek')
    expect(sonrakiDenemeMetni(simdi + 60_001, simdi)).toBe('2 dk sonra tekrar denenecek')
    expect(sonrakiDenemeMetni(simdi + 5 * 60_000, simdi)).toBe('5 dk sonra tekrar denenecek')
  })
})

describe('baglantiHatasiBasligi', () => {
  it('tüm hata nedenlerini önbellek var/yok durumuna göre doğru yazar', () => {
    expect(baglantiHatasiBasligi('cevrimdisi', false)).toBe('İnternet bağlantısı yok')
    expect(baglantiHatasiBasligi('cevrimdisi', true)).toBe(
      'İnternet bağlantısı yok — önbellekten gösteriliyor',
    )

    expect(baglantiHatasiBasligi('zaman_asimi', false)).toBe('Sunucu yanıt vermedi')
    expect(baglantiHatasiBasligi('zaman_asimi', true)).toBe(
      'Sunucu yanıt vermedi — son veri gösteriliyor',
    )

    expect(baglantiHatasiBasligi('sunucu', false)).toBe('Sunucuya ulaşılamıyor')
    expect(baglantiHatasiBasligi('sunucu', true)).toBe(
      'Sunucuya ulaşılamıyor — son veri gösteriliyor',
    )

    expect(baglantiHatasiBasligi('ag', false)).toBe('Bağlantı hatası')
    expect(baglantiHatasiBasligi('ag', true)).toBe('Bağlantı hatası — son veri gösteriliyor')

    expect(baglantiHatasiBasligi(null, false)).toBe('Bağlantı hatası')
    expect(baglantiHatasiBasligi(null, true)).toBe('Bağlantı hatası — son veri gösteriliyor')
  })
})
