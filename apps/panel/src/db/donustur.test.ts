import { describe, expect, it } from 'vitest'

import {
  ayarlarSatiriniDonustur,
  hedefSatiriniDonustur,
  ondalikSayiCoz,
  oturumSatiriniDonustur,
  saatMetniNormallestir,
} from './donustur.ts'

describe('panel DB donusturuculeri', () => {
  it('PostgreSQL HH:MM:SS ve 24:00:00 saatlerini HH:MM bicimine cevirir', () => {
    expect(saatMetniNormallestir('04:00:00')).toBe('04:00')
    expect(saatMetniNormallestir('24:00:00')).toBe('24:00')
    expect(saatMetniNormallestir('23:30')).toBe('23:30')
  })

  it('ayarlar satiri null ise varsayilan ayarlari dondurur', () => {
    expect(ayarlarSatiriniDonustur(null).gunBaslangici).toBe('04:00')
    expect(ayarlarSatiriniDonustur(null).uyanikBitis).toBe('24:00')
  })

  it('Turkce virgullu ve noktali ondalik sayilari cozer', () => {
    expect(ondalikSayiCoz('3,5')).toBe(3.5)
    expect(ondalikSayiCoz('10000')).toBe(10000)
    expect(ondalikSayiCoz(' 0,75 ')).toBe(0.75)
    expect(ondalikSayiCoz('')).toBeNull()
    expect(ondalikSayiCoz('abc')).toBeNull()
  })

  it('hedef satirini markali bitisTarihi ile donusturur', () => {
    const hedef = hedefSatiriniDonustur({
      id: '11111111-1111-4111-8111-111111111111',
      user_id: '22222222-2222-4222-8222-222222222222',
      baslik: 'Adım',
      metrik: 'adim',
      periyot: 'gunluk',
      yon: 'en_az',
      sira: 10,
      arkaplanda_goster: true,
      bitis_tarihi: '2026-12-11',
      olusturuldu: '2026-12-01T00:00:00Z',
      guncellendi: '2026-12-01T00:00:00Z',
    })
    expect(hedef.bitisTarihi).toBe('2026-12-11')
    expect(hedef.arkaplandaGoster).toBe(true)
  })

  it('oturum satirini epoch milisaniye ve dogrulanmis kategoriyle donusturur', () => {
    const oturum = oturumSatiriniDonustur({
      kategori: 'satranc',
      uygulama: 'chess-coach',
      baslangic: '2026-12-13T18:00:00Z',
      bitis: '2026-12-13T18:30:00Z',
    })
    expect(oturum).toEqual({
      kategori: 'satranc',
      uygulama: 'chess-coach',
      baslangicMs: Date.parse('2026-12-13T18:00:00Z'),
      bitisMs: Date.parse('2026-12-13T18:30:00Z'),
    })

    expect(() =>
      oturumSatiriniDonustur({
        kategori: 'bilinmeyen',
        uygulama: null,
        baslangic: '2026-12-13T18:00:00Z',
        bitis: '2026-12-13T18:30:00Z',
      }),
    ).toThrow(RangeError)

    expect(() =>
      oturumSatiriniDonustur({
        kategori: 'ders',
        uygulama: null,
        baslangic: '2026-12-13T19:00:00Z',
        bitis: '2026-12-13T18:30:00Z',
      }),
    ).toThrow(RangeError)
  })
})
