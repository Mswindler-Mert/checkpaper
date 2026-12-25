import { METRIK_KAYITLARI } from '@checkpaper/core'
import { describe, expect, it } from 'vitest'

import { cihazTuruAdi, kapsamMetni, metrikAdi } from './adlar.ts'

const HAM_ANAHTAR = /[a-z]+_[a-z]+/

describe('ekranda gösterilen adlar', () => {
  it('kayitli hicbir metrik ham anahtariyla gorunmez', () => {
    expect(metrikAdi('ders_dk')).toBe('Ders / aktif süre')
    for (const { metrik } of METRIK_KAYITLARI) expect(metrikAdi(metrik)).not.toMatch(HAM_ANAHTAR)
  })

  it('kayitli olmayan metrik "Ozel metrik" olarak gorunur', () => {
    expect(metrikAdi('su_bardagi')).toBe('Özel metrik')
  })

  it('cihaz turu ve kapsamlari Turkce gorunur', () => {
    expect(cihazTuruAdi('android')).toBe('Android yardımcı')
    expect(kapsamMetni(['okuma', 'oturum_yazma', 'metrik_yazma'])).toBe(
      'okuma, oturum gönderme, günlük değer gönderme',
    )
    expect(kapsamMetni([])).toBe('—')
  })
})
