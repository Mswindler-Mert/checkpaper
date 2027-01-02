import { gunAnahtariYap, type Halka, type Kart } from '@checkpaper/core'
import { describe, expect, it } from 'vitest'

import { ayYolu, gunIsi, haftaSehri, kalanMetni } from './gunIsi.ts'

const kart = (yon: 'en_az' | 'en_cok', sonuc: 'tam' | 'yok') =>
  ({ yon, sonuc, kesin: false }) as Kart
const bugun = gunAnahtariYap('2027-01-02')

describe('gün işleri', () => {
  it('limit iş sayılmaz, görev ve hedef birlikte sayılır', () => {
    const isler = gunIsi(
      { gunlukKartlar: [kart('en_az', 'tam'), kart('en_az', 'yok'), kart('en_cok', 'tam')] },
      { acik: [], bugunBiten: 1, bugunToplam: 4 },
    )
    expect(isler).toEqual({ biten: 2, toplam: 6 })
    expect(kalanMetni(isler)).toBe('4 iş kaldı')
  })

  it('gün başında ne var, sonunda bitti der', () => {
    expect(kalanMetni({ biten: 0, toplam: 3 })).toBe('Bugün 3 iş var')
    expect(kalanMetni({ biten: 3, toplam: 3 })).toBe('Bugünlük bitti')
    expect(kalanMetni({ biten: 0, toplam: 0 })).toBe('Bugün boş')
  })

  it('şehir yedi gündür; bugünün pencereleri işler, son ışık her şey bitince yanar', () => {
    const halkalar = new Map<ReturnType<typeof gunAnahtariYap>, Halka>([
      [gunAnahtariYap('2027-01-01'), 'bronz'],
      [gunAnahtariYap('2026-12-31'), 'kalkan'],
    ])
    const sehir = haftaSehri(bugun, { biten: 29, toplam: 30 }, halkalar)
    expect(sehir.map((g) => g.harf)).toEqual(['Pz', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct'])
    expect(sehir[6]).toMatchObject({ bugun: true, pencere: 15, yanan: 14 })
    expect(sehir[5]).toMatchObject({ pencere: 6, yanan: 3 })
    expect(sehir[4]).toMatchObject({ yanan: 6, halka: 'kalkan' })
    expect(sehir[0]).toMatchObject({ pencere: 0 })
  })

  it('ay boşken çizilmez, doluyken tam dairedir', () => {
    expect(ayYolu(0, 10)).toBe('')
    expect(ayYolu(1, 10)).toMatch(/Z$/)
    expect(ayYolu(0.25, 10)).not.toBe(ayYolu(0.75, 10))
  })
})
