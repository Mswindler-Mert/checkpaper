import { gunAnahtariYap, sonTarihYap } from '@checkpaper/core'
import { describe, expect, it } from 'vitest'

import {
  gecikmeMetni,
  haftaGunuBasligi,
  haftaPlanMetni,
  kisaGunMetni,
  kompaktSonTarihMetni,
  sonTarihMetni,
  sureMetni,
  tarihMetni,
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

  it('bugün ve yarın için göreli gün adı kullanır', () => {
    const bugunSon = sonTarihYap(bugun, '23:59', saatDilimi)
    expect(sonTarihMetni(bugunSon, bugun, saatDilimi)).toBe('Son: bugün 23:59')

    const yarinSon = sonTarihYap(gunAnahtariYap('2026-12-28'), '09:30', saatDilimi)
    expect(sonTarihMetni(yarinSon, bugun, saatDilimi)).toBe('Son: yarın 09:30')
  })

  it('diğer günler için tarihMetni kullanır', () => {
    const sonraki = sonTarihYap(gunAnahtariYap('2026-12-30'), '23:59', saatDilimi)
    const metin = sonTarihMetni(sonraki, bugun, saatDilimi)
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

describe('haftaGunuBasligi, kisaGunMetni ve kompaktSonTarihMetni', () => {
  const bugun = gunAnahtariYap('2026-12-27')
  const saatDilimi = 'Europe/Istanbul'

  it('hafta günü başlığını bugün vurgusuyla üretir', () => {
    expect(haftaGunuBasligi(bugun, bugun)).toBe('Bugün · Paz 27 Ara')
    expect(haftaGunuBasligi(gunAnahtariYap('2026-12-28'), bugun)).toBe('Pzt 28 Ara')
  })

  it('kısa gün metnini bugün/yarın için yazıyla döndürür', () => {
    expect(kisaGunMetni(bugun, bugun)).toBe('Bugün')
    expect(kisaGunMetni(gunAnahtariYap('2026-12-28'), bugun)).toBe('Yarın')
    expect(kisaGunMetni(gunAnahtariYap('2026-12-30'), bugun)).toContain('30')
  })

  it('kompakt son tarih metninde aynı gün için yalnızca saati gösterir', () => {
    const ayniGun = sonTarihYap(gunAnahtariYap('2026-12-28'), '23:59', saatDilimi)
    expect(kompaktSonTarihMetni(ayniGun, gunAnahtariYap('2026-12-28'), bugun, saatDilimi)).toBe(
      'Son: 23:59',
    )

    const baskaGun = sonTarihYap(gunAnahtariYap('2026-12-30'), '18:00', saatDilimi)
    expect(kompaktSonTarihMetni(baskaGun, gunAnahtariYap('2026-12-28'), bugun, saatDilimi)).toMatch(
      /^Son: .*30.*Ara.*18:00$/,
    )
  })
})
