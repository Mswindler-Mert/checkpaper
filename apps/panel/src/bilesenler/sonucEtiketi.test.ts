import type { Kart } from '@checkpaper/core'
import { describe, expect, it } from 'vitest'

import { sonucEtiketi } from './sonucEtiketi.ts'

const kart = (ek: Partial<Kart>): Kart => ({
  hedefId: 'h',
  baslik: 'Hedef',
  metrik: 'sosyal_dk',
  periyot: 'gunluk',
  yon: 'en_cok',
  birim: 'dk',
  sira: 10,
  arkaplandaGoster: true,
  deger: 15,
  bugunkuKatki: 15,
  tamEsik: 60,
  bronzEsik: 90,
  sonuc: 'tam',
  kesin: false,
  manuel: true,
  bugunManuel: true,
  not: '',
  ...ek,
})

describe('sonucEtiketi', () => {
  it('gun surerken en_cok hedefi "Simdilik tam" gosterir (kesin: false)', () => {
    expect(sonucEtiketi(kart({}), false).metin).toBe('Şimdilik tam')
  })

  it('gun kapaninca kesin tam/bronz gosterir', () => {
    expect(sonucEtiketi(kart({ kesin: true }), true).metin).toBe('Tam')
    expect(sonucEtiketi(kart({ kesin: true, sonuc: 'bronz' }), true).metin).toBe('Bronz')
  })

  it('veri yoksa Bekliyor / Veri yok, limit asiminda Limit asildi dondurur', () => {
    expect(sonucEtiketi(kart({ deger: undefined, sonuc: 'yok' }), false).metin).toBe('Bekliyor')
    expect(sonucEtiketi(kart({ deger: undefined, sonuc: 'yok' }), true).metin).toBe('Veri yok')
    expect(sonucEtiketi(kart({ deger: 120, sonuc: 'yok' }), false).metin).toBe('Limit aşıldı')
  })

  it('en_az hedefte bugun bos ise Devam ediyor, kapanmis gunde Yapilmadi dondurur', () => {
    const enAz = { yon: 'en_az' as const, metrik: 'adim', deger: 100, sonuc: 'yok' as const }
    expect(sonucEtiketi(kart({ ...enAz, kesin: true }), false).metin).toBe('Devam ediyor')
    expect(sonucEtiketi(kart({ ...enAz, kesin: true }), true).metin).toBe('Yapılmadı')
  })
})
