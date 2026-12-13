import { describe, expect, it } from 'vitest'

import { gunAnahtariYap } from './gun.ts'
import { kartTamamlandiMi, tamamlanmaAnligi, tamamlanmaFarki } from './kutlama.ts'
import type { Kart } from './ozet.ts'

const g = (tarih: string) => gunAnahtariYap(tarih)

function kart(ek: Partial<Kart> & { hedefId: string }): Kart {
  return {
    baslik: ek.hedefId,
    metrik: 'adim',
    periyot: 'gunluk',
    yon: 'en_az',
    birim: 'adım',
    sira: 0,
    arkaplandaGoster: true,
    deger: 0,
    bugunkuKatki: 0,
    tamEsik: 10,
    bronzEsik: null,
    sonuc: 'yok',
    kesin: true,
    manuel: false,
    bugunManuel: false,
    not: '',
    ...ek,
  }
}

function ozet(gun: string, gunHalkasi: string, gunluk: Kart[], haftalik: Kart[] = []) {
  return { bugun: g(gun), gunHalkasi, gunlukKartlar: gunluk, haftalikKartlar: haftalik }
}

describe('kartTamamlandiMi', () => {
  it('tam en_az karti tamamlanmis sayar', () => {
    expect(kartTamamlandiMi({ sonuc: 'tam', kesin: false, yon: 'en_az' })).toBe(true)
  })
  it('en_cok karti yalnizca kesinse tamamlanmis sayar', () => {
    expect(kartTamamlandiMi({ sonuc: 'tam', kesin: false, yon: 'en_cok' })).toBe(false)
    expect(kartTamamlandiMi({ sonuc: 'tam', kesin: true, yon: 'en_cok' })).toBe(true)
  })
  it('bronz ve yok sonucu tamamlanmis sayilmaz', () => {
    expect(kartTamamlandiMi({ sonuc: 'bronz', kesin: true, yon: 'en_az' })).toBe(false)
    expect(kartTamamlandiMi({ sonuc: 'yok', kesin: true, yon: 'en_az' })).toBe(false)
  })
})

describe('tamamlanmaFarki', () => {
  const adimBos = kart({ hedefId: 'adim' })
  const adimTam = kart({ hedefId: 'adim', sonuc: 'tam', deger: 10 })
  const dersTam = kart({ hedefId: 'ders', sonuc: 'tam', deger: 10 })

  it('ilk yuklemede (onceki yok) kutlama yapmaz', () => {
    const simdiki = tamamlanmaAnligi(ozet('2026-12-14', 'tam', [adimTam]))
    expect(tamamlanmaFarki(null, simdiki)).toEqual({ yeniKartlar: [], gunTamamlandi: false })
  })

  it('gun degisince kutlama yapmaz', () => {
    const onceki = tamamlanmaAnligi(ozet('2026-12-13', 'yok', [adimBos]))
    const simdiki = tamamlanmaAnligi(ozet('2026-12-14', 'tam', [adimTam]))
    expect(tamamlanmaFarki(onceki, simdiki)).toEqual({ yeniKartlar: [], gunTamamlandi: false })
  })

  it('yeni tamamlanan karti ve gun halkasini bildirir', () => {
    const onceki = tamamlanmaAnligi(ozet('2026-12-14', 'yok', [adimBos, dersTam]))
    const simdiki = tamamlanmaAnligi(ozet('2026-12-14', 'tam', [adimTam, dersTam]))
    expect(tamamlanmaFarki(onceki, simdiki)).toEqual({ yeniKartlar: ['adim'], gunTamamlandi: true })
  })

  it('zaten tamamlanmis kart ve halka tekrar kutlanmaz', () => {
    const an = tamamlanmaAnligi(ozet('2026-12-14', 'tam', [adimTam]))
    expect(tamamlanmaFarki(an, an)).toEqual({ yeniKartlar: [], gunTamamlandi: false })
  })

  it('haftalik kartlari da izler; gun halkasi degismeden kart kutlanabilir', () => {
    const haftalikBos = kart({ hedefId: 'spor', periyot: 'haftalik' })
    const haftalikTam = kart({ hedefId: 'spor', periyot: 'haftalik', sonuc: 'tam' })
    const onceki = tamamlanmaAnligi(ozet('2026-12-14', 'bronz', [], [haftalikBos]))
    const simdiki = tamamlanmaAnligi(ozet('2026-12-14', 'bronz', [], [haftalikTam]))
    expect(tamamlanmaFarki(onceki, simdiki)).toEqual({
      yeniKartlar: ['spor'],
      gunTamamlandi: false,
    })
  })

  it('geri alinan tamamlanma sonra yeniden tamamlanirsa tekrar kutlanir', () => {
    const tam = tamamlanmaAnligi(ozet('2026-12-14', 'tam', [adimTam]))
    const bos = tamamlanmaAnligi(ozet('2026-12-14', 'yok', [adimBos]))
    expect(tamamlanmaFarki(tam, bos).yeniKartlar).toEqual([])
    expect(tamamlanmaFarki(bos, tam).yeniKartlar).toEqual(['adim'])
  })
})
