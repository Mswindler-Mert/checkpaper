import { describe, expect, it } from 'vitest'

import {
  BICIMLEYICI_ONBELLEK_SINIRI,
  bicimleyiciOnbellekBoyutu,
  gunAnahtari,
  gunBaslangiciDakika,
} from './gun.ts'

// Europe/Istanbul 2016'dan beri sabit UTC+3: İstanbul saati = UTC + 3 saat.
const an = (utc: string) => new Date(utc)

describe('gunAnahtari (04:00 sınırı, İstanbul)', () => {
  it('03:59 önceki güne yazılır', () => {
    expect(gunAnahtari(an('2026-12-12T00:59:00Z'), '04:00')).toBe('2026-12-11')
  })

  it('04:00 aynı güne yazılır', () => {
    expect(gunAnahtari(an('2026-12-12T01:00:00Z'), '04:00')).toBe('2026-12-12')
  })

  it('gece yarısının hemen sonrası önceki gündür', () => {
    expect(gunAnahtari(an('2026-12-11T21:00:00Z'), '04:00')).toBe('2026-12-11')
  })

  it('akşam saatleri aynı gündür', () => {
    expect(gunAnahtari(an('2026-12-12T20:30:00Z'), '04:00')).toBe('2026-12-12')
  })

  it('yıl dönümünde önceki yıla geçer', () => {
    // 2027-01-01 02:00 İstanbul
    expect(gunAnahtari(an('2026-12-31T23:00:00Z'), '04:00')).toBe('2026-12-31')
  })

  it('ay dönümünde önceki ayın son gününe geçer', () => {
    // 2026-03-01 01:00 İstanbul
    expect(gunAnahtari(an('2026-02-28T22:00:00Z'), '04:00')).toBe('2026-02-28')
  })

  it('artık yılda 29 Şubat bulunur', () => {
    // 2028-03-01 01:00 İstanbul
    expect(gunAnahtari(an('2028-02-29T22:00:00Z'), '04:00')).toBe('2028-02-29')
  })
})

describe('gunAnahtari (00:00 sınırı)', () => {
  it('takvim gününü verir', () => {
    expect(gunAnahtari(an('2026-12-11T21:00:00Z'), '00:00')).toBe('2026-12-12')
    expect(gunAnahtari(an('2026-12-11T20:59:00Z'), '00:00')).toBe('2026-12-11')
  })

  it('UTC tarihi değil yerel tarihi kullanır', () => {
    // UTC'de hâlâ 11 Aralık, İstanbul'da 12 Aralık 01:30
    expect(gunAnahtari(an('2026-12-11T22:30:00Z'), '00:00')).toBe('2026-12-12')
  })
})

describe('gunAnahtari (saat dilimi)', () => {
  it('başka bir saat dilimi verilebilir', () => {
    expect(gunAnahtari(an('2026-12-12T03:00:00Z'), '04:00', 'UTC')).toBe('2026-12-11')
    expect(gunAnahtari(an('2026-12-12T04:00:00Z'), '04:00', 'UTC')).toBe('2026-12-12')
  })

  it('yaz saati geçişinde de duvar saatine göre çalışır', () => {
    // Berlin, 29 Mart 2026: 02:00 -> 03:00. 03:30 yerel saat (01:30Z) hâlâ önceki gün.
    expect(gunAnahtari(an('2026-03-29T01:30:00Z'), '04:00', 'Europe/Berlin')).toBe('2026-03-28')
    // 04:00 yerel saat (02:00Z) yeni gün.
    expect(gunAnahtari(an('2026-03-29T02:00:00Z'), '04:00', 'Europe/Berlin')).toBe('2026-03-29')
  })
})

describe('geçersiz girişler', () => {
  it('geçersiz zamanı reddeder', () => {
    expect(() => gunAnahtari(new Date('olmaz'), '04:00')).toThrow(RangeError)
  })

  it.each(['4:00', '25:00', '04:60', '12:00', '23:30', '', '04.00'])(
    'geçersiz gün başlangıcını reddeder: %j',
    (deger) => {
      expect(() => gunAnahtari(an('2026-12-12T12:00:00Z'), deger)).toThrow(RangeError)
    },
  )

  it('bilinmeyen saat dilimini reddeder', () => {
    expect(() => gunAnahtari(an('2026-12-12T12:00:00Z'), '04:00', 'Mars/Olympus')).toThrow(
      RangeError,
    )
  })
})

describe('gunBaslangiciDakika', () => {
  it('dakikaya çevirir', () => {
    expect(gunBaslangiciDakika('00:00')).toBe(0)
    expect(gunBaslangiciDakika('04:00')).toBe(240)
    expect(gunBaslangiciDakika('11:59')).toBe(719)
  })
})

describe('biçimleyici önbelleği', () => {
  it('sınırı aşmaz ve çıkarılan saat dilimi yeniden doğru hesaplanır', () => {
    const dilimler = Intl.supportedValuesOf('timeZone').slice(0, BICIMLEYICI_ONBELLEK_SINIRI * 3)
    for (const dilim of dilimler) gunAnahtari(an('2026-12-12T12:00:00Z'), '04:00', dilim)
    expect(bicimleyiciOnbellekBoyutu()).toBe(BICIMLEYICI_ONBELLEK_SINIRI)

    expect(gunAnahtari(an('2026-12-12T00:59:00Z'), '04:00', 'Europe/Istanbul')).toBe('2026-12-11')
    expect(bicimleyiciOnbellekBoyutu()).toBe(BICIMLEYICI_ONBELLEK_SINIRI)
  })

  it('geçersiz saat dilimi önbelleğe girmez', () => {
    const once = bicimleyiciOnbellekBoyutu()
    expect(() => gunAnahtari(an('2026-12-12T12:00:00Z'), '04:00', 'Gecersiz/Dilim')).toThrow(
      RangeError,
    )
    expect(bicimleyiciOnbellekBoyutu()).toBe(once)
  })
})
