import { describe, expect, it } from 'vitest'

import { heatmapBagliMi, odakAdresi } from './odak.ts'

/** Heatmap'in adresi okuma biçimi (`bugun.js` `odakBaglantisiniOku`). */
function heatmapOkur(adres: string | null) {
  const p = new URLSearchParams(new URL(adres!).hash.slice(1))
  return { ad: p.get('odak'), dk: p.get('dk') }
}

describe('odakAdresi', () => {
  it('ders adını ve dakikayı koyar', () => {
    expect(odakAdresi('Fizik', 45)).toBe('http://127.0.0.1:8765/#odak=Fizik&dk=45')
  })

  it.each(['Bilgisayar Ağları', 'A&dk=999', 'C++ / C#', '100% "ek" <b>', 'x=y?z'])(
    'Heatmap %s adını aynen okur',
    (ad) => {
      expect(heatmapOkur(odakAdresi(ad, 30))).toEqual({ ad, dk: '30' })
    },
  )

  it('süre yoksa dk yazmaz, varsa Heatmap sınırında tutar', () => {
    expect(heatmapOkur(odakAdresi('Fizik', null)).dk).toBeNull()
    expect(heatmapOkur(odakAdresi('Fizik', 0)).dk).toBeNull()
    expect(heatmapOkur(odakAdresi('Fizik', 0.4)).dk).toBe('1')
    expect(heatmapOkur(odakAdresi('Fizik', 22.5)).dk).toBe('23')
    expect(heatmapOkur(odakAdresi('Fizik', 2000)).dk).toBe('960')
  })

  it('adı boşsa adres yoktur', () => {
    expect(odakAdresi('  ', 30)).toBeNull()
  })
})

describe('heatmapBagliMi', () => {
  it('yalnız iptal edilmemiş Heatmap sayılır', () => {
    expect(heatmapBagliMi([])).toBe(false)
    expect(heatmapBagliMi([{ tur: 'android', iptal_edildi: null }])).toBe(false)
    expect(heatmapBagliMi([{ tur: 'heatmap', iptal_edildi: '2026-12-01T00:00:00Z' }])).toBe(false)
    expect(heatmapBagliMi([{ tur: 'heatmap', iptal_edildi: null }])).toBe(true)
  })
})
