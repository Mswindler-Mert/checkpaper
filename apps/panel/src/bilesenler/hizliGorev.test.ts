import { gunAnahtariYap, sonTarihYap, type Gorev } from '@checkpaper/core'
import { describe, expect, it } from 'vitest'

import { gorevTasi, hizliGirdi, type HizliSecim } from './hizliGorev.ts'

const TZ = 'Europe/Istanbul'
const AYAR = { gunBaslangici: '04:00', saatDilimi: TZ }
const g = gunAnahtariYap
const CUMA = g('2027-01-01')
const CMT = g('2027-01-02')
const PAZAR = g('2027-01-03')
const an = (gun: string, saat: string) => sonTarihYap(g(gun), saat, TZ)

const secim = (alanlar: Partial<HizliSecim> = {}): HizliSecim => ({
  baslik: ' Rapor ',
  gun: 'bugun',
  tarih: '',
  saat: '',
  dk: null,
  ders: '',
  ...alanlar,
})

const gorev = (alanlar: Partial<Gorev>): Gorev => ({
  id: 'x',
  baslik: 'Rapor',
  isAdi: '',
  aciklama: 'not',
  gun: CUMA,
  hafta: null,
  sonTarihMs: null,
  tahminiDk: 45,
  zorluk: null,
  tekrar: null,
  yapildiMs: null,
  olusturulduMs: 0,
  ...alanlar,
})

describe('hizliGirdi', () => {
  it('hazır seçenekleri göreve çevirir', () => {
    expect(
      hizliGirdi(secim({ gun: 'yarin', saat: '18:30', dk: 45, ders: 'Ağlar' }), CMT, AYAR),
    ).toMatchObject({
      baslik: 'Rapor',
      isAdi: 'Ağlar',
      gun: PAZAR,
      hafta: null,
      tahminiDk: 45,
      sonTarihMs: an('2027-01-03', '18:30'),
    })
  })

  it('"bugün 01:00" bu gecenin saatidir', () => {
    expect(hizliGirdi(secim({ saat: '01:00' }), CMT, AYAR)?.sonTarihMs).toBe(
      an('2027-01-03', '01:00'),
    )
  })

  it('bu hafta pazartesiye yazılır ve saat taşımaz', () => {
    expect(hizliGirdi(secim({ gun: 'hafta', saat: '10:00' }), CMT, AYAR)).toMatchObject({
      gun: null,
      hafta: '2026-12-28',
      sonTarihMs: null,
    })
  })

  it('başlık ya da tarih eksikse görev çıkmaz', () => {
    expect(hizliGirdi(secim({ baslik: '  ' }), CMT, AYAR)).toBeNull()
    expect(hizliGirdi(secim({ gun: 'gun', tarih: '2027-02-31' }), CMT, AYAR)).toBeNull()
  })
})

describe('gorevTasi', () => {
  const simdi = an('2027-01-02', '15:00')

  it('günü değiştirir, diğer alanları korur', () => {
    expect(gorevTasi(gorev({}), PAZAR, simdi, AYAR)).toMatchObject({
      gun: PAZAR,
      aciklama: 'not',
      tahminiDk: 45,
      sonTarihMs: null,
    })
  })

  it('son tarihi bugün olan görev yarına kaçmaz', () => {
    const sonTarihMs = an('2027-01-02', '23:30')
    expect(gorevTasi(gorev({ sonTarihMs }), PAZAR, simdi, AYAR)).toMatchObject({
      gun: CMT,
      sonTarihMs,
    })
  })

  it('geçmiş son tarihi aynı saatte yeni güne taşır, o saat de geçtiyse gün sonuna', () => {
    const gecmis = gorev({ sonTarihMs: an('2027-01-01', '10:00') })
    expect(gorevTasi(gecmis, PAZAR, simdi, AYAR).sonTarihMs).toBe(an('2027-01-03', '10:00'))
    expect(gorevTasi(gecmis, CMT, simdi, AYAR).sonTarihMs).toBe(an('2027-01-02', '23:59'))
  })

  it('gece yarısından sonra bugüne alınca mantıksal günün son dakikasını seçer', () => {
    const gece = an('2027-01-03', '01:30')
    const gecmis = gorev({ sonTarihMs: an('2027-01-01', '10:00') })
    const sonuc = gorevTasi(gecmis, CMT, gece, AYAR)
    expect(sonuc.sonTarihMs).toBe(an('2027-01-03', '03:59'))
    expect(sonuc.sonTarihMs!).toBeGreaterThan(gece)

    const geceSaati = gorev({ sonTarihMs: an('2027-01-02', '02:30') })
    expect(gorevTasi(geceSaati, CMT, gece, AYAR).sonTarihMs).toBe(an('2027-01-03', '02:30'))
  })

  it('mantıksal günün son dakikası da geçtiyse son tarihi boş bırakır', () => {
    const sonSaniye = an('2027-01-03', '03:59') + 30_000
    const gecmis = gorev({ sonTarihMs: an('2027-01-01', '10:00') })
    expect(gorevTasi(gecmis, CMT, sonSaniye, AYAR).sonTarihMs).toBeNull()

    const sifirSinir = { gunBaslangici: '00:00', saatDilimi: TZ }
    const geceSon = an('2027-01-02', '23:59') + 30_000
    expect(gorevTasi(gecmis, CMT, geceSon, sifirSinir).sonTarihMs).toBeNull()
  })
})
