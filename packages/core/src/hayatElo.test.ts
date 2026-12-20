import { describe, expect, it } from 'vitest'

import { gunAnahtariYap, gunEkle } from './gun.ts'
import {
  BASLANGIC_ELO,
  TABAN_ELO,
  beklenenEloSkoru,
  hayatEloHesapla,
  hayatEloUnvani,
} from './hayatElo.ts'
import { TUM_HAFTA_GUNLERI, VARSAYILAN_AYARLAR, type Girdi, type GunlukMetrik } from './tipler.ts'

const g = (tarih: string) => gunAnahtariYap(tarih)

function adimGirdisi(
  baslangic: string,
  gunDegerleri: ReadonlyArray<readonly [string, number]>,
  aktifGunler: readonly number[] = TUM_HAFTA_GUNLERI,
): Girdi {
  const metrikler: GunlukMetrik[] = gunDegerleri.map(([t, deger]) => ({
    tarih: g(t),
    metrik: 'adim',
    kaynak: 'health_connect',
    deger,
  }))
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
    ],
    surumler: [
      {
        hedefId: 'adim',
        gecerliBaslangic: g(baslangic),
        tamEsik: 10000,
        bronzEsik: 5000,
        aktifGunler,
      },
    ],
    isaretler: [],
    metrikler,
  }
}

describe('hayatEloHesapla', () => {
  it('hedefsiz veya yeni kullanıcıda 1200 başlangıç puanı ve Baslangic unvanı döner', () => {
    const bos: Girdi = {
      ayarlar: { ...VARSAYILAN_AYARLAR },
      hedefler: [],
      surumler: [],
      isaretler: [],
      metrikler: [],
    }
    const sonuc = hayatEloHesapla(bos, g('2026-12-15'))
    expect(sonuc).toEqual({
      guncelElo: BASLANGIC_ELO,
      zirveElo: BASLANGIC_ELO,
      son7GunDegisim: 0,
      son30GunDegisim: 0,
      aktifGunSayisi: 0,
      unvan: 'Baslangic',
      zamanSerisi: [],
    })
    expect(beklenenEloSkoru(1200)).toBeCloseTo(0.5, 5)
  })

  it('tam, bronz, kalkan, notr ve devam eden bugün kurallarını doğru uygular', () => {
    // 7 tam gün -> +1 kalkan kazanır. 8. gün (2026-12-08) veri yok -> kalkan devreye girer (degisim = 0).
    // 9. gün (2026-12-09) bronz -> pozitif ama daha küçük artış.
    // 10. gün (2026-12-10 = bugün) henüz veri yok -> devam eden bugün cezalandırılmaz (degisim = 0).
    const kayitlar: Array<[string, number]> = [
      ['2026-12-01', 12000],
      ['2026-12-02', 12000],
      ['2026-12-03', 12000],
      ['2026-12-04', 12000],
      ['2026-12-05', 12000],
      ['2026-12-06', 12000],
      ['2026-12-07', 12000],
      // 2026-12-08 boş -> kalkan!
      ['2026-12-09', 6000], // bronz
    ]
    const sonuc = hayatEloHesapla(adimGirdisi('2026-12-01', kayitlar), g('2026-12-10'))

    // İlk gün 1200'de K=28 * (1 - 0.5) = +14 -> 1214
    expect(sonuc.zamanSerisi[0]).toMatchObject({
      tarih: '2026-12-01',
      halka: 'tam',
      degisim: 14,
      elo: 1214,
    })

    const kalkanGunu = sonuc.zamanSerisi.find((x) => x.tarih === '2026-12-08')
    expect(kalkanGunu).toMatchObject({ halka: 'kalkan', degisim: 0 })

    const bronzGunu = sonuc.zamanSerisi.find((x) => x.tarih === '2026-12-09')
    expect(bronzGunu?.halka).toBe('bronz')

    const bugunKaydi = sonuc.zamanSerisi.find((x) => x.tarih === '2026-12-10')
    expect(bugunKaydi).toMatchObject({
      halka: 'notr',
      degisim: 0,
      devamEdenBugun: true,
    })
    expect(sonuc.guncelElo).toBeGreaterThan(1270)
    expect(sonuc.unvan).toBe('Duzenli')
  })

  it('14 aktif günden sonra K=28 kalibrasyondan K=20 standart faktöre geçer ve nötr günleri atlar', () => {
    // Yalnızca hafta içi aktif (Pzt-Cum = [1,2,3,4,5]), hafta sonu nötr.
    const bas = g('2026-11-02') // Pazartesi
    const veriler: Array<[string, number]> = []
    for (let i = 0; i < 21; i += 1) {
      veriler.push([gunEkle(bas, i), 11000])
    }
    const sonuc = hayatEloHesapla(
      adimGirdisi('2026-11-02', veriler, [1, 2, 3, 4, 5]),
      gunEkle(bas, 20),
    )
    const notrGunler = sonuc.zamanSerisi.filter((k) => k.halka === 'notr')
    expect(notrGunler.length).toBe(6)
    expect(notrGunler.every((k) => k.degisim === 0)).toBe(true)
    expect(sonuc.aktifGunSayisi).toBe(15)
    expect(sonuc.unvan).toBe('Odakli')
  })

  it('uzun boş seride taban ELO 800 altına düşmez', () => {
    // 2026-07-01'den 2026-12-15'e kadar hiç veri yok -> taban ELO 800'de sabitlenir
    const sonuc = hayatEloHesapla(adimGirdisi('2026-07-01', []), g('2026-12-15'))
    expect(sonuc.guncelElo).toBe(TABAN_ELO)
    expect(sonuc.zirveElo).toBe(BASLANGIC_ELO)
    expect(sonuc.zamanSerisi.every((k) => k.elo >= TABAN_ELO)).toBe(true)
    expect(hayatEloUnvani(1620)).toBe('Efsane')
    expect(hayatEloUnvani(1500)).toBe('Usta')
  })

  it('kapanmış haftalık hedef sonuçlarını pazar günlerinde ELO hesabına katar', () => {
    const girdi: Girdi = {
      ayarlar: { ...VARSAYILAN_AYARLAR },
      hedefler: [
        {
          id: 'spor',
          baslik: 'Haftada 3 antrenman',
          metrik: 'antrenman_sayisi',
          periyot: 'haftalik',
          yon: 'en_az',
          sira: 1,
          arkaplandaGoster: true,
          bitisTarihi: null,
        },
      ],
      surumler: [
        {
          hedefId: 'spor',
          gecerliBaslangic: g('2026-12-07'),
          tamEsik: 3,
          bronzEsik: 2,
          aktifGunler: [...TUM_HAFTA_GUNLERI],
        },
      ],
      isaretler: [],
      metrikler: ['2026-12-07', '2026-12-09', '2026-12-11'].map((t) => ({
        tarih: g(t),
        metrik: 'antrenman_sayisi',
        kaynak: 'hevy',
        deger: 1,
      })),
    }

    // 2026-12-14 Pazartesi itibarıyla geçen hafta (7-13 Aralık) kapanmıştır.
    const sonuc = hayatEloHesapla(girdi, g('2026-12-14'))
    const pazar = sonuc.zamanSerisi.find((k) => k.tarih === '2026-12-13')
    expect(pazar?.haftalikHalka).toBe('tam')
    expect(pazar?.degisim).toBeGreaterThan(0)
    expect(sonuc.guncelElo).toBeGreaterThan(BASLANGIC_ELO)
  })
})
