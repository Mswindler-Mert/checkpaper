import { describe, expect, it } from 'vitest'

import { hashYolunuCoz, sayfaHashDegeri } from './yonlendirme.ts'

describe('hashYolunuCoz', () => {
  it('geçerli yolları çözer', () => {
    expect(hashYolunuCoz('#/bugun')).toBe('bugun')
    expect(hashYolunuCoz('#/gorevler')).toBe('gorevler')
    expect(hashYolunuCoz('#/dersler')).toBe('dersler')
    expect(hashYolunuCoz('#/hedefler')).toBe('hedefler')
    expect(hashYolunuCoz('#/gecmis')).toBe('gecmis')
    expect(hashYolunuCoz('#/analiz')).toBe('analiz')
    expect(hashYolunuCoz('#/ozet')).toBe('ozet')
    expect(hashYolunuCoz('#/cihazlar')).toBe('cihazlar')
    expect(hashYolunuCoz('#/ayarlar')).toBe('ayarlar')
  })

  it('büyük/küçük harf, alt yol ve #/ eksikliğini normalize eder', () => {
    expect(hashYolunuCoz('#ANALIZ')).toBe('analiz')
    expect(hashYolunuCoz('#/Analiz/detay')).toBe('analiz')
    expect(hashYolunuCoz('#/ozet/2026-12-14')).toBe('ozet')
  })

  it('boş veya bilinmeyen yollarda bugun döner', () => {
    expect(hashYolunuCoz('')).toBe('bugun')
    expect(hashYolunuCoz('#/')).toBe('bugun')
    expect(hashYolunuCoz('#/bilinmeyen')).toBe('bugun')
  })
})

describe('sayfaHashDegeri', () => {
  it('sayfa yolunu #/<yol> biçimine çevirir', () => {
    expect(sayfaHashDegeri('analiz')).toBe('#/analiz')
    expect(sayfaHashDegeri('ozet')).toBe('#/ozet')
    expect(sayfaHashDegeri('bugun')).toBe('#/bugun')
    expect(sayfaHashDegeri('gorevler')).toBe('#/gorevler')
  })
})
