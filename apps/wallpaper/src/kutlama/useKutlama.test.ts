import { gunAnahtariYap, type TamamlanmaAnligi } from '@checkpaper/core'
import { describe, expect, it } from 'vitest'

import { BOS_KUTLAMA, kutlamaAdimiHesapla, type KutlamaDurumu } from './useKutlama.ts'

function anlik(gun: string, tamamlananlar: string[], gunTam = false): TamamlanmaAnligi {
  return {
    gun: gunAnahtariYap(gun),
    tamamlananlar: new Set(tamamlananlar),
    gunTam,
  }
}

describe('kutlamaAdimiHesapla', () => {
  it('ilk yüklemede ve gün dönümünde kutlama başlatmaz', () => {
    const ilk = kutlamaAdimiHesapla(
      BOS_KUTLAMA,
      null,
      anlik('2026-12-20', ['g1'], true),
      null,
      false,
    )
    expect(ilk).toEqual({ durum: BOS_KUTLAMA, zamanlayici: 'koru' })

    const gunDonumu = kutlamaAdimiHesapla(
      BOS_KUTLAMA,
      anlik('2026-12-19', ['g1'], true),
      anlik('2026-12-20', ['g1'], true),
      null,
      false,
    )
    expect(gunDonumu).toEqual({ durum: BOS_KUTLAMA, zamanlayici: 'koru' })
  })

  it('yeni tamamlanan kart ve gün halkasında kutlamayı başlatır', () => {
    const adim = kutlamaAdimiHesapla(
      BOS_KUTLAMA,
      anlik('2026-12-20', ['g1'], false),
      anlik('2026-12-20', ['g1', 'g2'], true),
      null,
      false,
    )
    expect(adim.zamanlayici).toBe('baslat')
    expect([...adim.durum.kartlar]).toEqual(['g2'])
    expect(adim.durum.gun).toBe(true)
  })

  it('iyimser tamamlama geri alındığında sürmekte olan kart ve gün kutlamasını iptal eder', () => {
    const aktif: KutlamaDurumu = { kartlar: new Set(['g2']), gun: true }
    const adim = kutlamaAdimiHesapla(
      aktif,
      anlik('2026-12-20', ['g1', 'g2'], true),
      anlik('2026-12-20', ['g1'], false),
      'g2',
      true,
    )
    expect(adim).toEqual({ durum: BOS_KUTLAMA, zamanlayici: 'temizle' })
  })

  it('işaret kaldırma geri alındığında oluşan sahte kart ve gün tamamlanmasını bastırır', () => {
    const adim = kutlamaAdimiHesapla(
      BOS_KUTLAMA,
      anlik('2026-12-20', ['g1'], false),
      anlik('2026-12-20', ['g1', 'g2'], true),
      'g2',
      true,
    )
    expect(adim).toEqual({ durum: BOS_KUTLAMA, zamanlayici: 'koru' })
  })

  it('haftalık bir hedefin geri alınması sürmekte olan günlük kutlamayı öldürmez', () => {
    const aktif: KutlamaDurumu = { kartlar: new Set(['g1']), gun: true }
    const adim = kutlamaAdimiHesapla(
      aktif,
      anlik('2026-12-20', ['g1', 'w1'], true),
      anlik('2026-12-20', ['g1'], true),
      'w1',
      true,
    )
    expect(adim).toEqual({ durum: aktif, zamanlayici: 'koru' })
  })

  it('geri alma bildirimi açıkken (yeniGeriAlma: false) aynı hedefin gerçek tamamlanmasını kutlar', () => {
    const adim = kutlamaAdimiHesapla(
      BOS_KUTLAMA,
      anlik('2026-12-20', ['g1'], false),
      anlik('2026-12-20', ['g1', 'g2'], true),
      'g2',
      false,
    )
    expect(adim.zamanlayici).toBe('baslat')
    expect([...adim.durum.kartlar]).toEqual(['g2'])
    expect(adim.durum.gun).toBe(true)
  })
})
