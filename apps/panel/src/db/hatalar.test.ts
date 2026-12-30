import { describe, expect, it } from 'vitest'

import { hataMesajiCoz } from './hatalar.ts'

describe('hataMesajiCoz', () => {
  it('bilinen kodları Türkçe açıklamaya çevirir', () => {
    expect(hataMesajiCoz({ code: '42501', message: 'permission denied' })).toContain('Yetki hatası')
    expect(hataMesajiCoz({ code: 'PGRST301', message: 'x' })).toContain('Oturum süresi doldu')
    expect(hataMesajiCoz({ code: 'PGRST106', message: 'x' })).toContain('Exposed schemas')
    expect(
      hataMesajiCoz({
        code: 'PGRST205',
        message: "Could not find the table 'checkpaper.gorevler' in the schema cache",
      }),
    ).toBe('Görevler tablosu henüz veritabanına eklenmemiş.')
  })

  it('PGRST205 başka bir tabloysa orijinal mesajı korur', () => {
    expect(
      hataMesajiCoz({
        code: 'PGRST205',
        message: "Could not find the table 'checkpaper.baska' in the schema cache",
      }),
    ).toBe("Could not find the table 'checkpaper.baska' in the schema cache")
  })

  it('kodu tanınmayan hatada sunucunun mesajını gösterir', () => {
    expect(hataMesajiCoz({ code: '23514', message: 'violates check constraint' })).toBe(
      'violates check constraint',
    )
  })

  it('ağ hatası gibi kodsuz Error mesajını korur', () => {
    expect(hataMesajiCoz(new TypeError('Failed to fetch'))).toBe('Failed to fetch')
  })

  it('kod taşıyan Error nesnesini de koduna göre çevirir', () => {
    const hata = Object.assign(new Error('permission denied'), { code: '42501' })
    expect(hataMesajiCoz(hata)).toContain('Yetki hatası')
  })

  it('zaten çevrilmiş mesajı ikinci kez çevirince kaybetmez', () => {
    const mesaj = hataMesajiCoz({ code: '42501', message: 'permission denied' })
    expect(hataMesajiCoz(mesaj)).toBe(mesaj)
  })

  it('bilgi yoksa bilinmeyen hata der', () => {
    for (const bos of [undefined, null, {}, '', '  ']) {
      expect(hataMesajiCoz(bos)).toBe('Bilinmeyen bir hata oluştu.')
    }
  })
})
