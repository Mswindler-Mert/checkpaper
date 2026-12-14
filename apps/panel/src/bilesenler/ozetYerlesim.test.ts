import { describe, expect, it } from 'vitest'

import { ALT_BOLGE_Y, EN_COK_SATIR, ozetYerlesimi, sonSatirAltKenari } from './ozetYerlesim.ts'

describe('ozetYerlesimi', () => {
  it('1-7 satırın hiçbiri alt filigran bölgesine taşmaz', () => {
    for (let n = 1; n <= EN_COK_SATIR; n += 1) {
      const y = ozetYerlesimi(n)
      expect(sonSatirAltKenari(y, n)).toBeLessThanOrEqual(ALT_BOLGE_Y)
      // Hedef başlığı üstteki zincir kutusunun altında başlar.
      expect(y.hedeflerBaslikY).toBeGreaterThanOrEqual(y.kutuY + y.kutuYukseklik)
    }
  })

  it('az hedefte rahat, çok hedefte kompakt yerleşim kullanır', () => {
    expect(ozetYerlesimi(3)).toMatchObject({
      kompakt: false,
      satirYuksekligi: 130,
      baslikPunto: 44,
    })
    expect(ozetYerlesimi(5).kompakt).toBe(false)
    expect(ozetYerlesimi(6).kompakt).toBe(true)
    expect(ozetYerlesimi(7).kompakt).toBe(true)
  })

  it('yazılar okunur boyutta kalır (7 satırda bile)', () => {
    const y = ozetYerlesimi(7)
    expect(y.baslikPunto).toBeGreaterThanOrEqual(34)
    expect(y.degerPunto).toBeGreaterThanOrEqual(27)
    expect(y.cubukYuksekligi).toBeGreaterThanOrEqual(14)
  })
})
