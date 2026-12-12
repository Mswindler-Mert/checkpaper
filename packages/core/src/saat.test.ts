import { describe, expect, it } from 'vitest'

import { ayarlariDogrula, bitisSaatiDakika, mantiksalGunDakikasi, saatDakika } from './saat.ts'
import { VARSAYILAN_AYARLAR } from './tipler.ts'

describe('saatDakika ve bitisSaatiDakika', () => {
  it('standart HH:MM saatlerini dakikaya çevirir', () => {
    expect(saatDakika('00:00')).toBe(0)
    expect(saatDakika('08:30')).toBe(510)
    expect(saatDakika('23:59')).toBe(1439)
  })

  it('saatDakika 24:00 değerini reddeder, bitisSaatiDakika 1440 olarak kabul eder', () => {
    expect(() => saatDakika('24:00')).toThrow(RangeError)
    expect(bitisSaatiDakika('24:00')).toBe(1440)
    expect(bitisSaatiDakika('01:15')).toBe(75)
  })

  it.each(['8:00', '24:01', '25:00', '12:60', '', '08.00'])(
    'geçersiz bitiş saatini reddeder: %j',
    (deger) => {
      expect(() => bitisSaatiDakika(deger)).toThrow(RangeError)
    },
  )
})

describe('mantiksalGunDakikasi (K15 gece yarısını aşan pencereler)', () => {
  it('04:00 gün sınırına göre gece yarısı sonrası saatleri aynı mantıksal güne sıralar', () => {
    const sinir = 240 // 04:00
    expect(mantiksalGunDakikasi(240, sinir)).toBe(0)
    expect(mantiksalGunDakikasi(480, sinir)).toBe(240) // 08:00
    expect(mantiksalGunDakikasi(1380, sinir)).toBe(1140) // 23:00
    expect(mantiksalGunDakikasi(1440, sinir, true)).toBe(1200) // 24:00
    expect(mantiksalGunDakikasi(0, sinir, true)).toBe(1200) // 00:00
    expect(mantiksalGunDakikasi(60, sinir, true)).toBe(1260) // 01:00 (ertesi takvim günü)
    expect(mantiksalGunDakikasi(240, sinir, true)).toBe(1440) // tam gün bitişi
  })
})

describe('ayarlariDogrula', () => {
  it('varsayılan ayarları, 00:00-24:00 aralığını ve gece yarısını geçen uyanık bitişi (01:00) kabul eder', () => {
    expect(ayarlariDogrula(VARSAYILAN_AYARLAR)).toBeNull()
    expect(ayarlariDogrula({ ...VARSAYILAN_AYARLAR, uyanikBitis: '01:00' })).toBeNull()
    expect(
      ayarlariDogrula({ ...VARSAYILAN_AYARLAR, uyanikBaslangic: '00:00', uyanikBitis: '24:00' }),
    ).toBeNull()
  })

  it('geçersiz gün başlangıcı, eşit uyanık saatler ve 12:00 öncesi gece başlangıcını reddeder', () => {
    expect(ayarlariDogrula({ ...VARSAYILAN_AYARLAR, gunBaslangici: '12:00' })).not.toBeNull()
    expect(
      ayarlariDogrula({ ...VARSAYILAN_AYARLAR, uyanikBaslangic: '08:00', uyanikBitis: '08:00' }),
    ).not.toBeNull()
    expect(
      ayarlariDogrula({ ...VARSAYILAN_AYARLAR, uyanikBaslangic: '00:00', uyanikBitis: '00:00' }),
    ).not.toBeNull()
    expect(ayarlariDogrula({ ...VARSAYILAN_AYARLAR, geceBaslangici: '11:59' })).not.toBeNull()
    expect(ayarlariDogrula({ ...VARSAYILAN_AYARLAR, saatDilimi: 'Mars/Olympus' })).not.toBeNull()
  })
})
