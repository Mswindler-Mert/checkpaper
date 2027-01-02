import { describe, expect, it } from 'vitest'

import { hashDegeri, hashKonumunuCoz } from './yonlendirme.ts'

describe('hashKonumunuCoz', () => {
  it('ekranı ve görünümünü çözer; görünüm yoksa ilkini verir', () => {
    expect(hashKonumunuCoz('#/bugun')).toEqual({ sayfa: 'bugun', gorunum: null })
    expect(hashKonumunuCoz('#/plan')).toEqual({ sayfa: 'plan', gorunum: 'hafta' })
    expect(hashKonumunuCoz('#/plan/dersler')).toEqual({ sayfa: 'plan', gorunum: 'dersler' })
    expect(hashKonumunuCoz('#/gecmis/yok')).toEqual({ sayfa: 'gecmis', gorunum: 'gunler' })
  })

  it('eski dokuz sekmenin adreslerini yeni yerine götürür', () => {
    expect(hashKonumunuCoz('#/gorevler')).toEqual({ sayfa: 'plan', gorunum: 'hafta' })
    expect(hashKonumunuCoz('#/dersler')).toEqual({ sayfa: 'plan', gorunum: 'dersler' })
    expect(hashKonumunuCoz('#ANALIZ')).toEqual({ sayfa: 'gecmis', gorunum: 'analiz' })
    expect(hashKonumunuCoz('#/ozet/2026-12-14')).toEqual({ sayfa: 'gecmis', gorunum: 'ozet' })
    expect(hashKonumunuCoz('#/cihazlar')).toEqual({ sayfa: 'ayarlar', gorunum: 'cihazlar' })
    expect(hashKonumunuCoz('#/ayarlar')).toEqual({ sayfa: 'ayarlar', gorunum: 'genel' })
  })

  it('boş ya da bilinmeyen adreste Bugün açılır', () => {
    for (const hash of ['', '#/', '#/bilinmeyen', '#/toString']) {
      expect(hashKonumunuCoz(hash).sayfa).toBe('bugun')
    }
  })
})

describe('hashDegeri', () => {
  it('varsayılan görünümü adrese yazmaz', () => {
    expect(hashDegeri('bugun')).toBe('#/bugun')
    expect(hashDegeri('plan', 'hafta')).toBe('#/plan')
    expect(hashDegeri('gecmis', 'ozet')).toBe('#/gecmis/ozet')
  })
})
