import { describe, expect, it } from 'vitest'

import { gunDegerCozumu, gunDegeri, haftaDegeri, oncelikliMetrikDegeri } from './deger.ts'
import { esikDegerlendir, esikleriDogrula } from './degerlendirme.ts'
import { gunAnahtariYap } from './gun.ts'
import { gecerliSurum, hedefAktifMi, ilkGecerliBaslangic } from './surum.ts'
import {
  TUM_HAFTA_GUNLERI,
  VARSAYILAN_AYARLAR,
  type Girdi,
  type Hedef,
  type HedefSurumu,
} from './tipler.ts'

const g = (tarih: string) => gunAnahtariYap(tarih)

const ornekHedef: Hedef = {
  id: 'h1',
  baslik: 'Adım',
  metrik: 'adim',
  periyot: 'gunluk',
  yon: 'en_az',
  sira: 10,
  arkaplandaGoster: true,
  bitisTarihi: null,
}

describe('surum secimi (gecerliSurum, ilkGecerliBaslangic, hedefAktifMi)', () => {
  const surumler: HedefSurumu[] = [
    {
      hedefId: 'h1',
      gecerliBaslangic: g('2026-12-10'),
      tamEsik: 12000,
      bronzEsik: 6000,
      aktifGunler: [1, 2, 3, 4, 5],
    },
    {
      hedefId: 'h1',
      gecerliBaslangic: g('2026-12-01'),
      tamEsik: 10000,
      bronzEsik: 5000,
      aktifGunler: TUM_HAFTA_GUNLERI,
    },
    {
      hedefId: 'h1',
      gecerliBaslangic: g('2026-12-20'),
      tamEsik: 15000,
      bronzEsik: 8000,
      aktifGunler: TUM_HAFTA_GUNLERI,
    },
  ]

  it('sirasiz girdide en son gecerli surumu secer; baslangictan once undefined doner', () => {
    expect(ilkGecerliBaslangic(surumler)).toBe('2026-12-01')
    expect(gecerliSurum(surumler, g('2026-11-30'))).toBeUndefined()
    expect(gecerliSurum(surumler, g('2026-12-01'))?.tamEsik).toBe(10000)
    expect(gecerliSurum(surumler, g('2026-12-09'))?.tamEsik).toBe(10000)
    // Aynı gün başlayan sürüm hemen geçerli olur (K2) ve gelecekteki sürüm bugünü etkilemez
    expect(gecerliSurum(surumler, g('2026-12-10'))?.tamEsik).toBe(12000)
    expect(gecerliSurum(surumler, g('2026-12-12'))?.tamEsik).toBe(12000)
  })

  it('bitisTarihi ve aktifGunler kurallarini uygular', () => {
    // 2026-12-12 Cumartesi (6): hafta içi sürümünde pasif
    const cumartesiSurumu = gecerliSurum(surumler, g('2026-12-12'))
    expect(hedefAktifMi(ornekHedef, cumartesiSurumu, g('2026-12-12'))).toBe(false)

    // 2026-12-11 Cuma (5): aktif, ancak bitisTarihi = 2026-12-10 ise pasif
    const cumaSurumu = gecerliSurum(surumler, g('2026-12-11'))
    expect(hedefAktifMi(ornekHedef, cumaSurumu, g('2026-12-11'))).toBe(true)
    expect(
      hedefAktifMi({ ...ornekHedef, bitisTarihi: g('2026-12-11') }, cumaSurumu, g('2026-12-11')),
    ).toBe(true)
    expect(
      hedefAktifMi({ ...ornekHedef, bitisTarihi: g('2026-12-10') }, cumaSurumu, g('2026-12-11')),
    ).toBe(false)
  })
})

describe('deger cozumu (manuel > otomatik, kaynak onceligi, haftalik toplam)', () => {
  const bazGirdi: Girdi = {
    ayarlar: VARSAYILAN_AYARLAR,
    hedefler: [ornekHedef],
    surumler: [],
    isaretler: [
      { hedefId: 'h1', tarih: g('2026-12-07'), deger: 0, not: 'dinlenme' },
      { hedefId: 'h1', tarih: g('2026-12-09'), deger: 4000, not: '' },
    ],
    metrikler: [
      { tarih: g('2026-12-07'), metrik: 'adim', kaynak: 'health_connect', deger: 8000 },
      { tarih: g('2026-12-08'), metrik: 'adim', kaynak: 'health_connect', deger: 6000 },
    ],
  }

  it('manuel 0 degeri otomatik 8000 degerini gecersiz kilar', () => {
    const pzt = gunDegerCozumu(ornekHedef, g('2026-12-07'), bazGirdi)
    expect(pzt).toEqual({ deger: 0, manuel: true, not: 'dinlenme' })

    const sali = gunDegerCozumu(ornekHedef, g('2026-12-08'), bazGirdi)
    expect(sali).toEqual({ deger: 6000, manuel: false, not: '' })

    expect(gunDegeri(ornekHedef, g('2026-12-10'), bazGirdi)).toBeUndefined()
  })

  it('haftalik toplami gun gun manuel gecersiz kilmayla hesaplar; veri yoksa undefined doner', () => {
    // Pazartesi manuel 0 (8000 ezildi) + Salı otomatik 6000 + Çarşamba manuel 4000 = 10000
    expect(haftaDegeri(ornekHedef, g('2026-12-07'), bazGirdi)).toBe(10000)
    expect(haftaDegeri(ornekHedef, g('2026-12-14'), bazGirdi)).toBeUndefined()
  })

  it('ayni gunde birden cok daily_metrics kaynagini toplamaz, oncelikli olani secer', () => {
    expect(
      oncelikliMetrikDegeri('adim', [
        { tarih: g('2026-12-12'), metrik: 'adim', kaynak: 'hevy', deger: 2000 },
        { tarih: g('2026-12-12'), metrik: 'adim', kaynak: 'health_connect', deger: 9500 },
      ]),
    ).toBe(9500)

    // Öncelik listesinde olmayan kaynaklar arasında sıra bağımsız seçim
    const k1 = { tarih: g('2026-12-12'), metrik: 'ozel', kaynak: 'b_kaynak', deger: 10 }
    const k2 = { tarih: g('2026-12-12'), metrik: 'ozel', kaynak: 'a_kaynak', deger: 20 }
    expect(oncelikliMetrikDegeri('ozel', [k1, k2])).toBe(20)
    expect(oncelikliMetrikDegeri('ozel', [k2, k1])).toBe(20)
  })
})

describe('esikDegerlendir ve esikleriDogrula', () => {
  it('en_az hedeflerde sinir degerlerini (esit = gecer) ve bronz = null durumunu degerlendirir', () => {
    const surum = { tamEsik: 10000, bronzEsik: 5000 }
    expect(esikDegerlendir('en_az', surum, undefined)).toBe('yok')
    expect(esikDegerlendir('en_az', surum, 4999)).toBe('yok')
    expect(esikDegerlendir('en_az', surum, 5000)).toBe('bronz')
    expect(esikDegerlendir('en_az', surum, 9999)).toBe('bronz')
    expect(esikDegerlendir('en_az', surum, 10000)).toBe('tam')

    const bronzsuz = { tamEsik: 1, bronzEsik: null }
    expect(esikDegerlendir('en_az', bronzsuz, 0)).toBe('yok')
    expect(esikDegerlendir('en_az', bronzsuz, 1)).toBe('tam')
  })

  it('en_cok hedeflerde tam = 0 gece kuralini ve K3 veri yoklugunu dogru degerlendirir', () => {
    const geceKurali = { tamEsik: 0, bronzEsik: 10 }
    expect(esikDegerlendir('en_cok', geceKurali, undefined)).toBe('yok')
    expect(esikDegerlendir('en_cok', geceKurali, 0)).toBe('tam')
    expect(esikDegerlendir('en_cok', geceKurali, 1)).toBe('bronz')
    expect(esikDegerlendir('en_cok', geceKurali, 10)).toBe('bronz')
    expect(esikDegerlendir('en_cok', geceKurali, 11)).toBe('yok')

    const bronzsuzLimit = { tamEsik: 60, bronzEsik: null }
    expect(esikDegerlendir('en_cok', bronzsuzLimit, 60)).toBe('tam')
    expect(esikDegerlendir('en_cok', bronzsuzLimit, 61)).toBe('yok')
  })

  it('yone gore ters bronz/tam esiklerini ve negatif sayilari reddeder', () => {
    expect(esikleriDogrula('en_az', 100, 50)).toBeNull()
    expect(esikleriDogrula('en_az', 100, 100)).toBeNull()
    expect(esikleriDogrula('en_az', 100, null)).toBeNull()
    expect(esikleriDogrula('en_az', 100, 101)).not.toBeNull()

    expect(esikleriDogrula('en_cok', 60, 90)).toBeNull()
    expect(esikleriDogrula('en_cok', 0, 0)).toBeNull()
    expect(esikleriDogrula('en_cok', 60, 59)).not.toBeNull()

    expect(esikleriDogrula('en_az', -1, null)).not.toBeNull()
    expect(esikleriDogrula('en_az', 10, -5)).not.toBeNull()
  })
})
