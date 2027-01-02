import { gunAnahtariYap, type GunlukMetrik } from '@checkpaper/core'
import { describe, expect, it } from 'vitest'

import { veriNabzi } from './veriNabzi.ts'

const SIMDI = Date.parse('2027-01-10T12:00:00Z')
const bugun = gunAnahtariYap('2027-01-10')
const once = (saat: number) => new Date(SIMDI - saat * 3_600_000).toISOString()
const cihaz = (ad: string, tur: string, saat: number | null, iptal = false) => ({
  ad,
  tur: tur as 'android',
  son_gorulme: saat === null ? null : once(saat),
  iptal_edildi: iptal ? once(1) : null,
})
const adim = (tarih: string): GunlukMetrik => ({
  tarih: gunAnahtariYap(tarih),
  metrik: 'adim',
  kaynak: 'health_connect',
  deger: 5000,
})
const nabiz = (cihazlar: ReturnType<typeof cihaz>[], metrikler = [adim('2027-01-10')]) =>
  veriNabzi(cihazlar, metrikler, bugun, SIMDI)

describe('veriNabzi', () => {
  it('veri geliyorsa yalnız son zamanı söyler', () => {
    expect(nabiz([cihaz('Telefon', 'android', 0.2)])).toEqual({
      metin: 'Telefon: son veri 12 dk önce',
      uyari: false,
    })
    expect(nabiz([cihaz('Telefon', 'android', 23)])?.uyari).toBe(false)
  })

  it('telefon bir gündür susuyorsa uyarır, iki haftadan sonra bırakır', () => {
    expect(nabiz([cihaz('Telefon', 'android', 49)])).toEqual({
      metin: 'Telefon 2 gündür veri göndermiyor',
      uyari: true,
    })
    expect(nabiz([cihaz('Telefon', 'android', 24 * 20)], [])?.uyari).toBe(false)
  })

  it('kullanılmayan tablet, kapalı bilgisayar ve iptal edilen cihaz uyarı çıkarmaz', () => {
    expect(
      nabiz([
        cihaz('Tablet', 'android', 100),
        cihaz('Telefon', 'android', 1),
        cihaz('Bilgisayar', 'heatmap', 100),
      ])?.uyari,
    ).toBe(false)
    expect(nabiz([cihaz('Eski', 'android', 48, true), cihaz('Yeni', 'android', null)])).toBeNull()
  })

  it('telefon konuşuyor ama adım kesildiyse onu söyler', () => {
    expect(nabiz([cihaz('Telefon', 'android', 1)], [adim('2027-01-07')])).toEqual({
      metin: 'Adım verisi 3 gündür gelmiyor',
      uyari: true,
    })
    expect(nabiz([cihaz('Telefon', 'android', 1)], [])?.uyari).toBe(false)
  })
})
