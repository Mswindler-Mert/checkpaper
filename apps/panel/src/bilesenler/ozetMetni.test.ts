import type { HaftalikOzet } from '@checkpaper/core'
import { describe, expect, it } from 'vitest'

import { haftaAraligiMetni, ozetSatirlari, ozetSatirPlani } from './ozetMetni.ts'

describe('haftaAraligiMetni', () => {
  it('aynı ay, ay değişimi ve yıl değişimi', () => {
    expect(haftaAraligiMetni('2026-12-07', '2026-12-13')).toBe('7–13 Aralık 2026')
    expect(haftaAraligiMetni('2026-11-30', '2026-12-06')).toBe('30 Kasım – 6 Aralık 2026')
    expect(haftaAraligiMetni('2026-12-28', '2027-01-03')).toBe('28 Aralık 2026 – 3 Ocak 2027')
  })
})

describe('ozetSatirlari', () => {
  const ozet = {
    gunlukHedefler: [
      {
        hedefId: 'a',
        baslik: 'Adım',
        birim: 'adım',
        yon: 'en_az',
        gunSayisi: 7,
        tamGun: 4,
        bronzGun: 2,
        toplam: 1,
      },
      {
        hedefId: 'b',
        baslik: 'Yeni',
        birim: 'dk',
        yon: 'en_az',
        gunSayisi: 0,
        tamGun: 0,
        bronzGun: 0,
        toplam: undefined,
      },
    ],
    haftalikHedefler: [
      {
        hedefId: 'w',
        baslik: 'Antrenman',
        birim: 'adet',
        yon: 'en_az',
        deger: 3,
        tamEsik: 4,
        bronzEsik: 3,
        sonuc: 'bronz',
      },
    ],
  } as unknown as HaftalikOzet

  it('haftalık hedefler önce gelir, oranlar doğru hesaplanır', () => {
    const satirlar = ozetSatirlari(ozet)
    expect(satirlar.map((s) => s.baslik)).toEqual(['Antrenman', 'Adım', 'Yeni'])
    expect(satirlar[0]).toMatchObject({ deger: '3 / 4 adet', oran: 0.75, tamOrani: 0 })
    expect(satirlar[1]).toMatchObject({ deger: '4/7 gün tam · 2 bronz' })
    expect(satirlar[1]?.oran).toBeCloseTo(6 / 7)
    expect(satirlar[1]?.tamOrani).toBeCloseTo(4 / 7)
    expect(satirlar[2]).toMatchObject({ deger: 'henüz yok', oran: 0, tamOrani: 0 })
  })

  it('satır sayısı sınırlanır', () => {
    expect(ozetSatirlari(ozet, 2)).toHaveLength(2)
  })

  it('sığmayan hedefler `+N hedef` özet satırına toplanır', () => {
    // 3 satır, 3 yuva: hepsi sığar.
    expect(ozetSatirPlani(ozet, 3)).toMatchObject({ fazla: 0, fazlaMetni: null })
    expect(ozetSatirPlani(ozet, 3).satirlar).toHaveLength(3)
    // 3 satır, 2 yuva: 1 satır + `+2 hedef` (özet satırı bir yuva tutar).
    const plan = ozetSatirPlani(ozet, 2)
    expect(plan.satirlar.map((s) => s.baslik)).toEqual(['Antrenman'])
    expect(plan).toMatchObject({ fazla: 2, fazlaMetni: '+2 hedef' })
  })
})
