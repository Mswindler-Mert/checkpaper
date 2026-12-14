import { describe, expect, it } from 'vitest'

import { gunAnahtariYap } from './gun.ts'
import { haftalikOzetHesapla, oncekiHaftaGunu } from './haftalikOzet.ts'
import { durumOzeti } from './ozet.ts'
import { TUM_HAFTA_GUNLERI, VARSAYILAN_AYARLAR, type Girdi } from './tipler.ts'

const g = (tarih: string) => gunAnahtariYap(tarih)

function girdi(): Girdi {
  const metrik = (tarih: string, ad: string, deger: number, kaynak: string) => ({
    tarih: g(tarih),
    metrik: ad,
    kaynak,
    deger,
  })
  const adimlar: Array<[string, number]> = [
    ['2026-12-07', 12000],
    ['2026-12-08', 6000],
    ['2026-12-09', 2000],
    ['2026-12-10', 11000],
    ['2026-12-11', 10000],
    ['2026-12-12', 5000],
    ['2026-12-13', 20000],
  ]
  return {
    ayarlar: { ...VARSAYILAN_AYARLAR },
    hedefler: [
      {
        id: 'adim',
        baslik: '10.000 adım',
        metrik: 'adim',
        periyot: 'gunluk',
        yon: 'en_az',
        sira: 1,
        arkaplandaGoster: true,
        bitisTarihi: null,
      },
      {
        id: 'spor',
        baslik: 'Haftada 4 antrenman',
        metrik: 'antrenman_sayisi',
        periyot: 'haftalik',
        yon: 'en_az',
        sira: 2,
        arkaplandaGoster: true,
        bitisTarihi: null,
      },
    ],
    surumler: [
      {
        hedefId: 'adim',
        gecerliBaslangic: g('2026-12-01'),
        tamEsik: 10000,
        bronzEsik: 5000,
        aktifGunler: [...TUM_HAFTA_GUNLERI],
      },
      {
        hedefId: 'spor',
        gecerliBaslangic: g('2026-12-01'),
        tamEsik: 4,
        bronzEsik: 3,
        aktifGunler: [...TUM_HAFTA_GUNLERI],
      },
    ],
    isaretler: [],
    metrikler: [
      ...adimlar.map(([t, d]) => metrik(t, 'adim', d, 'health_connect')),
      ...['2026-12-07', '2026-12-09', '2026-12-11', '2026-12-13'].map((t) =>
        metrik(t, 'antrenman_sayisi', 1, 'hevy'),
      ),
    ],
  }
}

describe('haftalikOzetHesapla', () => {
  it('tamamlanmış haftayı sayar: halkalar, zincir ve hedef özetleri', () => {
    // Çarşambadaki 2.000 adım zinciri kırar; Per-Paz 4 gün zincir.
    const ozet = haftalikOzetHesapla(girdi(), g('2026-12-10'), g('2026-12-14'))
    expect(ozet.haftaBaslangici).toBe('2026-12-07')
    expect(ozet.haftaSonu).toBe('2026-12-13')
    expect(ozet.suHaftaMi).toBe(false)
    expect(ozet.gunler.map((x) => x.halka)).toEqual([
      'tam',
      'bronz',
      'yok',
      'tam',
      'tam',
      'bronz',
      'tam',
    ])
    // Geçmişte kalan boş gün kırmızı (`yok`) kalır, `devam` olmaz.
    expect(ozet.gunler.some((x) => x.devam)).toBe(false)
    expect(ozet).toMatchObject({ tam: 4, bronz: 2, kalkan: 0, bos: 1, zincirUzunlugu: 4 })
    expect(ozet.gunlukHedefler).toEqual([
      expect.objectContaining({
        hedefId: 'adim',
        birim: 'adım',
        gunSayisi: 7,
        tamGun: 4,
        bronzGun: 2,
        toplam: 66000,
      }),
    ])
    expect(ozet.haftalikHedefler).toEqual([
      expect.objectContaining({ hedefId: 'spor', deger: 4, tamEsik: 4, sonuc: 'tam' }),
    ])
  })

  it('devam eden haftada gelecek günler null, bugün sürerken sayılmaz ve zinciri kırmaz', () => {
    const ozet = haftalikOzetHesapla(girdi(), g('2026-12-09'), g('2026-12-09'))
    expect(ozet.suHaftaMi).toBe(true)
    expect(ozet.gunler.map((x) => x.halka)).toEqual(['tam', 'bronz', 'yok', null, null, null, null])
    // Yalnızca sürmekte olan bugün `devam`; gelecek ve geçmiş günler değil.
    expect(ozet.gunler.map((x) => x.devam)).toEqual([
      false,
      false,
      true,
      false,
      false,
      false,
      false,
    ])
    expect(ozet).toMatchObject({ tam: 1, bronz: 1, kalkan: 0, bos: 0, zincirUzunlugu: 2 })
    expect(ozet.gunlukHedefler[0]).toMatchObject({ gunSayisi: 2, tamGun: 1, bronzGun: 1 })
    expect(ozet.gunlukHedefler[0]?.toplam).toBe(20000)
  })

  it('durumOzeti ile aynı zinciri verir (bugünün haftası)', () => {
    const veri = girdi()
    const simdi = new Date('2026-12-13T12:00:00Z')
    const bugun = g('2026-12-13')
    const genel = durumOzeti(veri, simdi)
    const hafta = haftalikOzetHesapla(veri, bugun, bugun)
    expect(hafta.zincirUzunlugu).toBe(genel.zincir.uzunluk)
    expect(hafta.unvan).toBe(genel.zincir.unvan)
  })

  it('hedefi olmayan kullanıcıda boş ve nötr özet verir', () => {
    const bos: Girdi = { ...girdi(), hedefler: [], surumler: [], metrikler: [] }
    const ozet = haftalikOzetHesapla(bos, g('2026-12-10'), g('2026-12-14'))
    expect(ozet.gunler.every((x) => x.halka === 'notr')).toBe(true)
    expect(ozet).toMatchObject({ tam: 0, bronz: 0, kalkan: 0, bos: 0, zincirUzunlugu: 0 })
    expect(ozet.gunlukHedefler).toEqual([])
    expect(ozet.haftalikHedefler).toEqual([])
  })

  it('oncekiHaftaGunu bir önceki haftanın pazartesisini verir', () => {
    expect(oncekiHaftaGunu(g('2026-12-10'))).toBe('2026-11-30')
  })
})
