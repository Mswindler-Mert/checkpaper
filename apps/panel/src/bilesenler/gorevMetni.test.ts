import { gunAnahtariYap, sonTarihYap } from '@checkpaper/core'
import { describe, expect, it } from 'vitest'

import {
  esikMetni,
  gecikmeMetni,
  haftaPlanMetni,
  kisaGunMetni,
  kompaktSonTarihMetni,
  sonTarihMetni,
  sureMetni,
  tarihMetni,
  uzunTarihMetni,
  zorlukMetni,
} from './gorevMetni.ts'

describe('tarihMetni', () => {
  it('UTC öğle üstünden Türkçe kısa tarih üretir', () => {
    const metin = tarihMetni(gunAnahtariYap('2026-12-30'))
    expect(metin).toContain('30')
    expect(metin).toContain('Ara')
    expect(metin).toContain('Çar')
  })
})

describe('sureMetni', () => {
  it('dakika ve saat biçimlerini üretir', () => {
    expect(sureMetni(45)).toBe('45 dk')
    expect(sureMetni(120)).toBe('2 sa')
    expect(sureMetni(150)).toBe('2 sa 30 dk')
    expect(sureMetni(0)).toBe('0 dk')
  })
})

describe('sonTarihMetni', () => {
  const bugun = gunAnahtariYap('2026-12-27')
  const saatDilimi = 'Europe/Istanbul'
  const ayarlar = { gunBaslangici: '04:00', saatDilimi }

  it('bugün ve yarın için göreli gün adı kullanır', () => {
    const bugunSon = sonTarihYap(bugun, '23:59', saatDilimi)
    expect(sonTarihMetni(bugunSon, bugun, ayarlar)).toBe('Son: bugün 23:59')

    const yarinSon = sonTarihYap(gunAnahtariYap('2026-12-28'), '09:30', saatDilimi)
    expect(sonTarihMetni(yarinSon, bugun, ayarlar)).toBe('Son: yarın 09:30')
  })

  it('gece yarısından sonra gün başlangıcından önceki son tarihi bugüne sayar', () => {
    const geceBir = sonTarihYap(gunAnahtariYap('2026-12-28'), '01:00', saatDilimi)
    expect(sonTarihMetni(geceBir, bugun, ayarlar)).toBe('Son: bugün 01:00')

    const sinirSonrasi = sonTarihYap(gunAnahtariYap('2026-12-28'), '04:00', saatDilimi)
    expect(sonTarihMetni(sinirSonrasi, bugun, ayarlar)).toBe('Son: yarın 04:00')
  })

  it('diğer günler için tarihMetni kullanır', () => {
    const sonraki = sonTarihYap(gunAnahtariYap('2026-12-30'), '23:59', saatDilimi)
    const metin = sonTarihMetni(sonraki, bugun, ayarlar)
    expect(metin).toMatch(/^Son: .*30.*Ara.*Çar.* 23:59$/)
  })
})

describe('haftaPlanMetni', () => {
  const bugun = gunAnahtariYap('2026-12-30')

  it('bu hafta ve gelecek haftayı adlandırır', () => {
    expect(haftaPlanMetni(gunAnahtariYap('2026-12-28'), bugun)).toBe('bu hafta')
    expect(haftaPlanMetni(gunAnahtariYap('2027-01-04'), bugun)).toBe('gelecek hafta')
  })
})

describe('gecikmeMetni ve zorlukMetni', () => {
  it('doğru Türkçe etiketleri döndürür', () => {
    expect(gecikmeMetni('son_tarih')).toBe('Süresi geçti')
    expect(gecikmeMetni('gun')).toBe('Günü geçti')
    expect(gecikmeMetni('hafta')).toBe('Haftası geçti')
    expect(zorlukMetni('kolay')).toBe('Kolay')
    expect(zorlukMetni('orta')).toBe('Orta')
    expect(zorlukMetni('zor')).toBe('Zor')
  })
})

describe('kisaGunMetni ve kompaktSonTarihMetni', () => {
  const bugun = gunAnahtariYap('2026-12-27')
  const saatDilimi = 'Europe/Istanbul'
  const ayarlar = { gunBaslangici: '04:00', saatDilimi }

  it('kısa gün metnini bugün/yarın için yazıyla döndürür', () => {
    expect(kisaGunMetni(bugun, bugun)).toBe('Bugün')
    expect(kisaGunMetni(gunAnahtariYap('2026-12-28'), bugun)).toBe('Yarın')
    expect(kisaGunMetni(gunAnahtariYap('2026-12-30'), bugun)).toContain('30')
  })

  it('kompakt son tarih metninde aynı mantıksal gün için yalnızca saati gösterir', () => {
    const ayniGun = sonTarihYap(gunAnahtariYap('2026-12-28'), '23:59', saatDilimi)
    expect(kompaktSonTarihMetni(ayniGun, gunAnahtariYap('2026-12-28'), bugun, ayarlar)).toBe(
      'Son: 23:59',
    )

    const geceAyniGun = sonTarihYap(gunAnahtariYap('2026-12-28'), '01:00', saatDilimi)
    expect(kompaktSonTarihMetni(geceAyniGun, bugun, bugun, ayarlar)).toBe('Son: 01:00')

    const baskaGun = sonTarihYap(gunAnahtariYap('2026-12-30'), '18:00', saatDilimi)
    expect(kompaktSonTarihMetni(baskaGun, gunAnahtariYap('2026-12-28'), bugun, ayarlar)).toMatch(
      /^Son: .*30.*Ara.*18:00$/,
    )
  })
})

describe('esikMetni ve uzunTarihMetni', () => {
  it('eşiği işaretsiz ve Türkçe sayıyla yazar', () => {
    expect(esikMetni('en_az', 8000, 'adım')).toBe('8.000 adım')
    expect(esikMetni('en_cok', 60, 'dk')).toBe('en çok 60 dk')
  })

  it('günü yazıyla verir, yılı yalnız başka yılda ekler', () => {
    const bugun = gunAnahtariYap('2027-01-02')
    expect(uzunTarihMetni(bugun)).toBe('2 Ocak Cumartesi')
    expect(uzunTarihMetni(gunAnahtariYap('2026-12-25'), bugun)).toBe('25 Aralık 2026')
    expect(uzunTarihMetni(bugun, bugun)).toBe('2 Ocak Cumartesi')
  })
})
