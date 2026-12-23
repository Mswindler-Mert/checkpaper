import { describe, expect, it } from 'vitest'

import {
  ayarlarSatiriniDonustur,
  chessComKullaniciDogrula,
  entegrasyonSatiriniDonustur,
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

  it('gece tasmasi: sutun yoksa undefined (gizli), bossa null, doluysa tarih', () => {
    const satir = {
      chess_com_kullanici: null,
      gece_baslangici: '23:00:00',
      gun_baslangici: '04:00:00',
      guncellendi: '2026-12-24T00:00:00Z',
      hevy_etkin: false,
      saat_dilimi: 'Europe/Istanbul',
      user_id: '22222222-2222-4222-8222-222222222222',
      uyanik_baslangic: '08:00:00',
      uyanik_bitis: '24:00:00',
    }
    // Migration oncesi yanit: sutun hic gelmez.
    const eski = satir as Parameters<typeof ayarlarSatiriniDonustur>[0]
    expect(ayarlarSatiriniDonustur(eski).geceTasmasiBaslangic).toBeUndefined()
    const yeni = (tarih: string | null) =>
      ayarlarSatiriniDonustur({ ...satir, gece_tasmasi_baslangic: tarih }).geceTasmasiBaslangic
    expect(yeni(null)).toBeNull()
    expect(yeni('2026-12-28')).toBe('2026-12-28')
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

  it('entegrasyon satiri yoksa Chess.com bos ve Hevy kapali doner', () => {
    expect(entegrasyonSatiriniDonustur(null)).toEqual({ chessComKullanici: '', hevyEtkin: false })
    expect(
      entegrasyonSatiriniDonustur({ chess_com_kullanici: 'Mert_1', hevy_etkin: true }),
    ).toEqual({ chessComKullanici: 'Mert_1', hevyEtkin: true })
    expect(entegrasyonSatiriniDonustur({ chess_com_kullanici: null, hevy_etkin: false })).toEqual({
      chessComKullanici: '',
      hevyEtkin: false,
    })
  })

  it('Chess.com kullanici adini veritabani kisitiyla ayni kuralla dogrular', () => {
    for (const gecerli of ['', '  ', 'abc', 'Mert_Satranc-1', 'a'.repeat(25), ' mert ']) {
      expect(chessComKullaniciDogrula(gecerli)).toBeNull()
    }
    for (const gecersiz of ['ab', 'a'.repeat(26), 'mert satranc', 'mert/../x', 'mert@x', 'çay']) {
      expect(chessComKullaniciDogrula(gecersiz)).not.toBeNull()
    }
  })
})
