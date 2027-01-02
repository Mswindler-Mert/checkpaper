import { describe, expect, it } from 'vitest'

import {
  ayarlarSatiriniDonustur,
  chessComKullaniciDogrula,
  entegrasyonSatiriniDonustur,
  gorevSatiriniDonustur,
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
      ders_kapasite_dk: 360,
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

  it('gorev satirini tum alanlariyla ve bos alanlarla donusturur', () => {
    const dolu = gorevSatiriniDonustur({
      id: '11111111-1111-4111-8111-111111111111',
      user_id: '22222222-2222-4222-8222-222222222222',
      baslik: 'Model eğit',
      is_adi: 'ML projesi',
      aciklama: '1. Veriyi temizle\n2. Modeli eğit',
      gun: '2026-12-28',
      hafta: null,
      son_tarih: '2026-12-30T21:00:00Z',
      tahmini_dk: 90,
      zorluk: 'zor',
      tekrar: 'gunluk',
      yapildi: '2026-12-28T15:00:00Z',
      olusturuldu: '2026-12-27T10:00:00Z',
      guncellendi: '2026-12-28T15:00:00Z',
    })
    expect(dolu).toEqual({
      id: '11111111-1111-4111-8111-111111111111',
      baslik: 'Model eğit',
      isAdi: 'ML projesi',
      aciklama: '1. Veriyi temizle\n2. Modeli eğit',
      gun: '2026-12-28',
      hafta: null,
      sonTarihMs: Date.parse('2026-12-30T21:00:00Z'),
      tahminiDk: 90,
      zorluk: 'zor',
      tekrar: 'gunluk',
      yapildiMs: Date.parse('2026-12-28T15:00:00Z'),
      olusturulduMs: Date.parse('2026-12-27T10:00:00Z'),
    })

    const sade = gorevSatiriniDonustur({
      id: '33333333-3333-4333-8333-333333333333',
      user_id: '22222222-2222-4222-8222-222222222222',
      baslik: 'Sade görev',
      is_adi: '',
      aciklama: '',
      gun: null,
      hafta: '2026-12-28',
      son_tarih: null,
      tahmini_dk: null,
      zorluk: null,
      tekrar: null,
      yapildi: null,
      olusturuldu: '2026-12-27T10:00:00Z',
      guncellendi: '2026-12-27T10:00:00Z',
    })
    expect(sade.aciklama).toBe('')
    expect(sade.hafta).toBe('2026-12-28')
    expect(sade.sonTarihMs).toBeNull()
    expect(sade.zorluk).toBeNull()
    expect(sade.tekrar).toBeNull()
    expect(sade.yapildiMs).toBeNull()

    const eskiSatir = {
      id: '44444444-4444-4444-8444-444444444444',
      user_id: '22222222-2222-4222-8222-222222222222',
      baslik: 'Eski görev',
      is_adi: '',
      aciklama: '',
      gun: '2026-12-28',
      hafta: null,
      son_tarih: null,
      tahmini_dk: null,
      zorluk: null,
      yapildi: null,
      olusturuldu: '2026-12-27T10:00:00Z',
      guncellendi: '2026-12-27T10:00:00Z',
    } as Parameters<typeof gorevSatiriniDonustur>[0]
    expect(gorevSatiriniDonustur(eskiSatir).tekrar).toBeNull()
  })

  it('gorev satirinda gecersiz zorluk, tekrar veya zaman varsa RangeError firlatir', () => {
    const temel = {
      id: '11111111-1111-4111-8111-111111111111',
      user_id: '22222222-2222-4222-8222-222222222222',
      baslik: 'Görev',
      is_adi: '',
      aciklama: '',
      gun: null,
      hafta: null,
      son_tarih: null,
      tahmini_dk: null,
      zorluk: null,
      tekrar: null,
      yapildi: null,
      olusturuldu: '2026-12-27T10:00:00Z',
      guncellendi: '2026-12-27T10:00:00Z',
    }
    expect(() => gorevSatiriniDonustur({ ...temel, zorluk: 'imkansiz' })).toThrow(RangeError)
    expect(() => gorevSatiriniDonustur({ ...temel, tekrar: 'aylik' })).toThrow(RangeError)
    expect(() => gorevSatiriniDonustur({ ...temel, son_tarih: 'bozuk' })).toThrow(RangeError)
    expect(() => gorevSatiriniDonustur({ ...temel, olusturuldu: 'bozuk' })).toThrow(RangeError)
  })
})
