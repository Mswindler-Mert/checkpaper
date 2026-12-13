import { describe, expect, it } from 'vitest'

import { gunIlerlemesi, tempoEtiketi, tempoHesapla, type TempoKarti } from './tempo.ts'
import { VARSAYILAN_AYARLAR, type Ayarlar } from './tipler.ts'

/** Europe/Istanbul (UTC+3, yaz saati yok): saat `ss:dd` -> UTC anı. */
const an = (gun: string, saat: string) => new Date(`${gun}T${saat}:00+03:00`)

// 2026-12-14 Pazartesi, 2026-12-16 Çarşamba
const PAZARTESI = '2026-12-14'
const CARSAMBA = '2026-12-16'

const adim = (deger: number | undefined, ek: Partial<TempoKarti> = {}): TempoKarti => ({
  periyot: 'gunluk',
  yon: 'en_az',
  deger,
  tamEsik: 10_000,
  sonuc: 'yok',
  ...ek,
})

describe('gunIlerlemesi', () => {
  it('uyanik saatlere (08:00-24:00) dogrusal yayilir', () => {
    expect(gunIlerlemesi(an(PAZARTESI, '08:00'), VARSAYILAN_AYARLAR)).toBe(0)
    expect(gunIlerlemesi(an(PAZARTESI, '16:00'), VARSAYILAN_AYARLAR)).toBe(0.5)
    expect(gunIlerlemesi(an(PAZARTESI, '20:00'), VARSAYILAN_AYARLAR)).toBe(0.75)
  })

  it('uyanik oncesi 0, gun sonu 1 dondurur (gece 00:00-04:00 onceki gunun sonudur)', () => {
    expect(gunIlerlemesi(an(PAZARTESI, '05:30'), VARSAYILAN_AYARLAR)).toBe(0)
    expect(gunIlerlemesi(an(PAZARTESI, '00:30'), VARSAYILAN_AYARLAR)).toBe(1)
    expect(gunIlerlemesi(an(PAZARTESI, '23:59'), VARSAYILAN_AYARLAR)).toBeCloseTo(0.999, 2)
  })

  it('gece yarisini gecen uyanik pencereyi destekler (08:00-02:00)', () => {
    const ayarlar: Ayarlar = { ...VARSAYILAN_AYARLAR, uyanikBitis: '02:00' }
    expect(gunIlerlemesi(an(PAZARTESI, '17:00'), ayarlar)).toBeCloseTo(0.5, 5)
    expect(gunIlerlemesi(an(PAZARTESI, '01:00'), ayarlar)).toBeCloseTo(17 / 18, 5)
  })

  it('tutarsiz uyanik saatlerinde tum mantiksal gune yayilir', () => {
    const ayarlar: Ayarlar = { ...VARSAYILAN_AYARLAR, uyanikBaslangic: '??', uyanikBitis: '24:00' }
    expect(gunIlerlemesi(an(PAZARTESI, '16:00'), ayarlar)).toBeCloseTo(0.5, 5)
  })
})

describe('tempoHesapla: gunluk en_az', () => {
  it('sabah erken dusuk deger tolerans icinde yesil kalir', () => {
    expect(tempoHesapla(adim(0), an(PAZARTESI, '08:30'), VARSAYILAN_AYARLAR).durum).toBe('yolunda')
  })

  it('beklenenin ustundeyse yesil, beklenen oran doner', () => {
    const sonuc = tempoHesapla(adim(5_200), an(PAZARTESI, '16:00'), VARSAYILAN_AYARLAR)
    expect(sonuc).toEqual({ durum: 'yolunda', beklenenOran: 0.5 })
  })

  it('geride ama telafi edilebilirse turuncu', () => {
    // 16:00'da beklenen 5.000; 3.000 yapildi, kalan %50 sureye 7.000 -> 1,4x plan hizi
    expect(tempoHesapla(adim(3_000), an(PAZARTESI, '16:00'), VARSAYILAN_AYARLAR).durum).toBe(
      'geride',
    )
  })

  it('kalan surede plan hizinin 2 katindan fazlasi gerekiyorsa kirmizi', () => {
    // 20:00'da kalan %25 sureye 7.000 -> 2,8x
    expect(tempoHesapla(adim(3_000), an(PAZARTESI, '20:00'), VARSAYILAN_AYARLAR).durum).toBe(
      'yetismez',
    )
  })

  it('tam esige ulasmis hedef her saatte yesildir', () => {
    expect(
      tempoHesapla(adim(10_000, { sonuc: 'tam' }), an(PAZARTESI, '09:00'), VARSAYILAN_AYARLAR)
        .durum,
    ).toBe('yolunda')
  })

  it('veri yoksa 0 sayilir', () => {
    expect(tempoHesapla(adim(undefined), an(PAZARTESI, '20:00'), VARSAYILAN_AYARLAR).durum).toBe(
      'yetismez',
    )
  })

  it('uyanik pencere bittiginde bronz geride, bos kirmizi sayilir', () => {
    const sonGece = an(PAZARTESI, '23:59')
    const bronz = adim(5_000, { sonuc: 'bronz' })
    expect(tempoHesapla(bronz, sonGece, VARSAYILAN_AYARLAR).durum).toBe('yetismez')
    const gunBitti = an(CARSAMBA, '00:30') // mantiksal gunun sonu (ilerleme 1)
    expect(tempoHesapla(bronz, gunBitti, VARSAYILAN_AYARLAR).durum).toBe('geride')
    expect(tempoHesapla(adim(1_000), gunBitti, VARSAYILAN_AYARLAR).durum).toBe('yetismez')
  })
})

describe('tempoHesapla: haftalik en_az', () => {
  const antrenman = (deger: number): TempoKarti => ({
    periyot: 'haftalik',
    yon: 'en_az',
    deger,
    tamEsik: 4,
    sonuc: 'yok',
  })

  it('carsamba ogle 1/4 antrenman turuncudur', () => {
    const sonuc = tempoHesapla(antrenman(1), an(CARSAMBA, '16:00'), VARSAYILAN_AYARLAR)
    expect(sonuc.durum).toBe('geride')
    expect(sonuc.beklenenOran).toBeCloseTo((2 + 0.5) / 7, 5)
  })

  it('pazartesi sabahi 0/4 yesildir', () => {
    expect(tempoHesapla(antrenman(0), an(PAZARTESI, '12:00'), VARSAYILAN_AYARLAR).durum).toBe(
      'yolunda',
    )
  })

  it('haftanin sonuna dogru 1/4 kirmizi olur', () => {
    expect(tempoHesapla(antrenman(1), an('2026-12-19', '20:00'), VARSAYILAN_AYARLAR).durum).toBe(
      'yetismez',
    )
  })

  it('carsamba 2/4 yesildir', () => {
    expect(tempoHesapla(antrenman(2), an(CARSAMBA, '16:00'), VARSAYILAN_AYARLAR).durum).toBe(
      'yolunda',
    )
  })
})

describe('tempoHesapla: en_cok', () => {
  const sosyal = (deger: number | undefined): TempoKarti => ({
    periyot: 'gunluk',
    yon: 'en_cok',
    deger,
    tamEsik: 60,
    sonuc: 'tam',
  })
  const simdi = an(PAZARTESI, '15:00')

  it('limitin %80inden once yesil, sonra turuncu, asimda kirmizi', () => {
    expect(tempoHesapla(sosyal(47), simdi, VARSAYILAN_AYARLAR).durum).toBe('yolunda')
    expect(tempoHesapla(sosyal(48), simdi, VARSAYILAN_AYARLAR).durum).toBe('geride')
    expect(tempoHesapla(sosyal(60), simdi, VARSAYILAN_AYARLAR).durum).toBe('geride')
    expect(tempoHesapla(sosyal(61), simdi, VARSAYILAN_AYARLAR).durum).toBe('yetismez')
  })

  it('beklenen oran yoktur; veri yoksa yesildir', () => {
    expect(tempoHesapla(sosyal(undefined), simdi, VARSAYILAN_AYARLAR)).toEqual({
      durum: 'yolunda',
      beklenenOran: null,
    })
  })

  it('limit 0 iken (gece kurali) 0 dk yesil, her dakika kirmizi', () => {
    const gece = (deger: number): TempoKarti => ({ ...sosyal(deger), tamEsik: 0 })
    expect(tempoHesapla(gece(0), simdi, VARSAYILAN_AYARLAR).durum).toBe('yolunda')
    expect(tempoHesapla(gece(1), simdi, VARSAYILAN_AYARLAR).durum).toBe('yetismez')
  })
})

describe('tempoEtiketi', () => {
  it('yone duyarli etiket verir', () => {
    expect(tempoEtiketi('geride', 'en_az')).toBe('Geride')
    expect(tempoEtiketi('geride', 'en_cok')).toBe('Limite yakın')
    expect(tempoEtiketi('yetismez', 'en_cok')).toBe('Limit aşıldı')
    expect(tempoEtiketi('yolunda', 'en_cok')).toBe('Güvende')
  })
})
