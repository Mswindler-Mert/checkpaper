import { describe, expect, it } from 'vitest'

import {
  BICIMLEYICI_ONBELLEK_SINIRI,
  bicimleyiciOnbellekBoyutu,
  bugun,
  gecerliGunMu,
  gunAnahtari,
  gunAnahtariYap,
  gunAraligi,
  gunBaslangiciDakika,
  gunEkle,
  gunFarki,
  haftaAnahtari,
  haftaBaslangici,
  haftaSonu,
  isoHaftaGunu,
  sonrakiGunSiniri,
} from './gun.ts'
import { VARSAYILAN_AYARLAR } from './tipler.ts'

// Europe/Istanbul 2016'dan beri sabit UTC+3: İstanbul saati = UTC + 3 saat.
const an = (utc: string) => new Date(utc)
const g = (tarih: string) => gunAnahtariYap(tarih)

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

describe('gecerliGunMu ve gunAnahtariYap', () => {
  it('gerçek takvim günlerini kabul eder (artık yıl dahil)', () => {
    expect(gecerliGunMu('2026-12-12')).toBe(true)
    expect(gecerliGunMu('2028-02-29')).toBe(true)
    expect(gunAnahtariYap('2026-01-01')).toBe('2026-01-01')
  })

  it.each([
    '',
    '2026-2-1',
    '2026/12/12',
    '2026-02-29',
    '2026-02-30',
    '2026-04-31',
    '2026-00-10',
    '2026-13-01',
    '2026-12-00',
    '2026-12-12T00:00:00Z',
  ])('geçersiz takvim gününü reddeder: %j', (deger) => {
    expect(gecerliGunMu(deger)).toBe(false)
    expect(() => gunAnahtariYap(deger)).toThrow(RangeError)
  })
})

describe('gün aritmetiği (gunEkle, gunFarki, gunAraligi)', () => {
  it('ay, yıl ve artık yıl geçişlerinde gün ekler ve çıkarır', () => {
    expect(gunEkle(g('2026-02-28'), 1)).toBe('2026-03-01')
    expect(gunEkle(g('2028-02-28'), 1)).toBe('2028-02-29')
    expect(gunEkle(g('2028-02-29'), 1)).toBe('2028-03-01')
    expect(gunEkle(g('2026-12-31'), 1)).toBe('2027-01-01')
    expect(gunEkle(g('2027-01-01'), -1)).toBe('2026-12-31')
  })

  it('tam sayı olmayan gün eklemeyi reddeder', () => {
    expect(() => gunEkle(g('2026-12-12'), 1.5)).toThrow(RangeError)
  })

  it('iki gün arasındaki işaretli farkı döndürür', () => {
    expect(gunFarki(g('2026-12-10'), g('2026-12-12'))).toBe(2)
    expect(gunFarki(g('2026-12-12'), g('2026-12-10'))).toBe(-2)
    expect(gunFarki(g('2026-12-12'), g('2026-12-12'))).toBe(0)
    expect(gunFarki(g('2028-02-28'), g('2028-03-01'))).toBe(2)
  })

  it('gün aralığını uçlar dahil üretir; ters aralıkta boş döner', () => {
    expect([...gunAraligi(g('2026-12-30'), g('2027-01-02'))]).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ])
    expect([...gunAraligi(g('2026-12-12'), g('2026-12-12'))]).toEqual(['2026-12-12'])
    expect([...gunAraligi(g('2026-12-13'), g('2026-12-12'))]).toEqual([])
  })
})

describe('ISO hafta yardımcıları', () => {
  it('pazartesi = 1 ... pazar = 7 döndürür', () => {
    // 2026-12-07 Pazartesi ... 2026-12-13 Pazar
    expect(isoHaftaGunu(g('2026-12-07'))).toBe(1)
    expect(isoHaftaGunu(g('2026-12-09'))).toBe(3)
    expect(isoHaftaGunu(g('2026-12-12'))).toBe(6)
    expect(isoHaftaGunu(g('2026-12-13'))).toBe(7)
  })

  it('hafta başlangıcı (pazartesi) ve hafta sonunu (pazar) bulur', () => {
    expect(haftaBaslangici(g('2026-12-07'))).toBe('2026-12-07')
    expect(haftaBaslangici(g('2026-12-12'))).toBe('2026-12-07')
    expect(haftaBaslangici(g('2026-12-13'))).toBe('2026-12-07')
    expect(haftaSonu(g('2026-12-12'))).toBe('2026-12-13')
    expect(haftaAnahtari(g('2026-12-13'))).toBe('2026-12-07')
  })

  it('pazartesi 02:00 (04:00 gün sınırıyla) önceki haftanın pazarına düşer', () => {
    // 2026-12-14 Pazartesi 02:00 İstanbul = 2026-12-13T23:00:00Z
    const mantiksalGun = gunAnahtari(an('2026-12-13T23:00:00Z'), '04:00')
    expect(mantiksalGun).toBe('2026-12-13')
    expect(isoHaftaGunu(mantiksalGun)).toBe(7)
    expect(haftaAnahtari(mantiksalGun)).toBe('2026-12-07')
  })
})

describe('bugun ve sonrakiGunSiniri', () => {
  it('ayarlara göre bugünü ve bir sonraki 04:00 sınırını bulur', () => {
    // 2026-12-12 03:59:30 İstanbul (00:59:30Z) -> bugün hâlâ 11 Aralık, sınır 30 sn sonra (01:00:00Z)
    const gece = an('2026-12-12T00:59:30Z')
    expect(bugun(gece, VARSAYILAN_AYARLAR)).toBe('2026-12-11')
    expect(sonrakiGunSiniri(gece, VARSAYILAN_AYARLAR).toISOString()).toBe(
      '2026-12-12T01:00:00.000Z',
    )

    // Tam 04:00:00 İstanbul (01:00:00Z) -> bugün 12 Aralık, sonraki sınır ertesi gün 04:00
    const tamSinir = an('2026-12-12T01:00:00Z')
    expect(bugun(tamSinir, VARSAYILAN_AYARLAR)).toBe('2026-12-12')
    expect(sonrakiGunSiniri(tamSinir, VARSAYILAN_AYARLAR).toISOString()).toBe(
      '2026-12-13T01:00:00.000Z',
    )
  })

  it('yaz saati geçiş gününde doğru duvar saati sınırını bulur', () => {
    // Berlin 29 Mart 2026: 02:00 CET (+1) -> 03:00 CEST (+2); 04:00 CEST = 02:00Z
    const ayar = { gunBaslangici: '04:00', saatDilimi: 'Europe/Berlin' }
    const oncekiAksam = an('2026-03-28T20:00:00Z')
    expect(sonrakiGunSiniri(oncekiAksam, ayar).toISOString()).toBe('2026-03-29T02:00:00.000Z')
  })
})
