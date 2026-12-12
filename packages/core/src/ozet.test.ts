import { describe, expect, it } from 'vitest'

import { gunAnahtariYap } from './gun.ts'
import { haftaHalkasi, haftaZinciriHesapla } from './hafta.ts'
import { durumOzeti, gunlukKartlariHesapla } from './ozet.ts'
import { TUM_HAFTA_GUNLERI, VARSAYILAN_AYARLAR, type Girdi, type Hedef } from './tipler.ts'

const g = (tarih: string) => gunAnahtariYap(tarih)

const antrenmanHedefi: Hedef = {
  id: 'spor',
  baslik: 'Antrenman',
  metrik: 'antrenman_sayisi',
  periyot: 'haftalik',
  yon: 'en_az',
  sira: 20,
  arkaplandaGoster: true,
  bitisTarihi: null,
}

describe('haftalik degerlendirme ve hafta zinciri (K6, K10, K16)', () => {
  it('hafta ortasi esik degisiminde kapanmis haftayi pazar, mevcut haftayi bugunku surumle degerlendirir (K6)', () => {
    const girdi: Girdi = {
      ayarlar: VARSAYILAN_AYARLAR,
      hedefler: [antrenmanHedefi],
      surumler: [
        // 30 Kasım Pazartesi: haftada 4 antrenman
        {
          hedefId: 'spor',
          gecerliBaslangic: g('2026-11-30'),
          tamEsik: 4,
          bronzEsik: 3,
          aktifGunler: TUM_HAFTA_GUNLERI,
        },
        // 3 Aralık Perşembe: eşik 2'ye düşürüldü -> o hafta pazar günü (6 Aralık) 2 eşiğiyle tam olur
        {
          hedefId: 'spor',
          gecerliBaslangic: g('2026-12-03'),
          tamEsik: 2,
          bronzEsik: 1,
          aktifGunler: TUM_HAFTA_GUNLERI,
        },
      ],
      isaretler: [
        { hedefId: 'spor', tarih: g('2026-12-01'), deger: 1, not: 'Push' },
        { hedefId: 'spor', tarih: g('2026-12-04'), deger: 1, not: 'Pull' },
      ],
      metrikler: [],
    }

    expect(haftaHalkasi(g('2026-11-30'), g('2026-12-10'), girdi)).toBe('tam')
    // İçinde bulunulan hafta (7-13 Aralık) henüz boş -> zinciri kırmaz, uzunluk 1 kalır
    expect(haftaZinciriHesapla(g('2026-12-10'), girdi)).toEqual({
      uzunluk: 1,
      buHaftaDahil: false,
    })
  })

  it('carsamba acilan haftalik hedefin ilk kismi haftasi tutmazsa notr sayilir, tutarsa zinciri uzatir (K16)', () => {
    const bazGirdi: Girdi = {
      ayarlar: VARSAYILAN_AYARLAR,
      hedefler: [antrenmanHedefi],
      surumler: [
        // 2 Aralık Çarşamba günü oluşturuldu (30 Kasım Pazartesi haftasının ortası)
        {
          hedefId: 'spor',
          gecerliBaslangic: g('2026-12-02'),
          tamEsik: 4,
          bronzEsik: 3,
          aktifGunler: TUM_HAFTA_GUNLERI,
        },
      ],
      isaretler: [{ hedefId: 'spor', tarih: g('2026-12-05'), deger: 1, not: '' }],
      metrikler: [],
    }

    // İlk kısmi haftada 1/4 yapıldı -> tutmadı ama kısmi hafta olduğu için 'notr'
    expect(haftaHalkasi(g('2026-11-30'), g('2026-12-10'), bazGirdi)).toBe('notr')
    expect(haftaZinciriHesapla(g('2026-12-10'), bazGirdi).uzunluk).toBe(0)

    // Aynı kısmi ilk haftada 3/4 (bronz) yapılırsa sayılır ve zinciri 1 yapar
    const tutanGirdi: Girdi = {
      ...bazGirdi,
      isaretler: [
        { hedefId: 'spor', tarih: g('2026-12-03'), deger: 1, not: '' },
        { hedefId: 'spor', tarih: g('2026-12-05'), deger: 2, not: '' },
      ],
    }
    expect(haftaHalkasi(g('2026-11-30'), g('2026-12-10'), tutanGirdi)).toBe('bronz')
    expect(haftaZinciriHesapla(g('2026-12-10'), tutanGirdi)).toEqual({
      uzunluk: 1,
      buHaftaDahil: false,
    })
  })
})

describe('durumOzeti', () => {
  it('hic hedef yokken Baslangic unvani ve sifir zincir dondurur', () => {
    const bos: Girdi = {
      ayarlar: VARSAYILAN_AYARLAR,
      hedefler: [],
      surumler: [],
      isaretler: [],
      metrikler: [],
    }
    const ozet = durumOzeti(bos, new Date('2026-12-12T12:00:00Z'))
    expect(ozet.bugun).toBe('2026-12-12')
    expect(ozet.gunHalkasi).toBe('notr')
    expect(ozet.zincir.uzunluk).toBe(0)
    expect(ozet.zincir.unvan).toBe('Başlangıç')
    expect(ozet.kalkanNotu).toBeNull()
    expect(ozet.gunlukKartlar).toEqual([])
    expect(ozet.haftalikKartlar).toEqual([])
  })

  it('7 tam gunden sonra bos gecen dunu kalkanla kapatir, not gosterir; gec gelen veriyle kalkani iade eder', () => {
    const ders: Hedef = {
      id: 'ders',
      baslik: 'Ders',
      metrik: 'ders_dk',
      periyot: 'gunluk',
      yon: 'en_az',
      sira: 20,
      arkaplandaGoster: true,
      bitisTarihi: null,
    }
    const sosyal: Hedef = {
      id: 'sosyal',
      baslik: 'Sosyal Medya',
      metrik: 'sosyal_dk',
      periyot: 'gunluk',
      yon: 'en_cok',
      sira: 10,
      arkaplandaGoster: false,
      bitisTarihi: null,
    }

    // 4-10 Aralık arası 7 tam gün, 11 Aralık dün boş, 12 Aralık bugün
    const tamGunler = [
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
    ]

    const bazGirdi: Girdi = {
      ayarlar: VARSAYILAN_AYARLAR,
      hedefler: [ders, sosyal],
      surumler: [
        {
          hedefId: 'ders',
          gecerliBaslangic: g('2026-12-04'),
          tamEsik: 60,
          bronzEsik: 30,
          aktifGunler: TUM_HAFTA_GUNLERI,
        },
        {
          hedefId: 'sosyal',
          gecerliBaslangic: g('2026-12-12'),
          tamEsik: 60,
          bronzEsik: 90,
          aktifGunler: TUM_HAFTA_GUNLERI,
        },
      ],
      isaretler: [
        ...tamGunler.map((t) => ({ hedefId: 'ders', tarih: g(t), deger: 90, not: '' })),
        // Bugün (12 Aralık): sosyal = 15 dk (şimdilik tam ama kesin: false), ders = 90 dk (tam, kesin: true)
        { hedefId: 'sosyal', tarih: g('2026-12-12'), deger: 15, not: '' },
        { hedefId: 'ders', tarih: g('2026-12-12'), deger: 90, not: '' },
      ],
      metrikler: [],
    }

    const simdi = new Date('2026-12-12T15:00:00Z')
    const ozet = durumOzeti(bazGirdi, simdi)

    expect(ozet.zincir.uzunluk).toBe(9) // 7 tam + 1 kalkan (11 Aralık) + 1 bugün (12 Aralık)
    expect(ozet.zincir.hak).toBe(0)
    expect(ozet.zincir.unvan).toBe('Haftalık Zincir')
    expect(ozet.kalkanNotu).toEqual({ gun: '2026-12-11' })

    // Kart sıralaması (sira: 10 sosyal, 20 ders) ve kesin bayrağı (K9)
    expect(ozet.gunlukKartlar.map((k) => k.hedefId)).toEqual(['sosyal', 'ders'])
    expect(ozet.gunlukKartlar[0]?.kesin).toBe(false)
    expect(ozet.gunlukKartlar[1]?.kesin).toBe(true)

    // Geçmiş gün kartlarında en_cok dahil kesin = true olur
    const gecmisKartlar = gunlukKartlariHesapla(g('2026-12-10'), g('2026-12-12'), bazGirdi)
    expect(gecmisKartlar[0]?.kesin).toBe(true)

    // Dünkü veri sonradan girilirse kalkan harcanmamış olur ve not kaybolur
    const duzeltilmisGirdi: Girdi = {
      ...bazGirdi,
      isaretler: [
        ...bazGirdi.isaretler,
        { hedefId: 'ders', tarih: g('2026-12-11'), deger: 60, not: 'gec giris' },
      ],
    }
    const guncelOzet = durumOzeti(duzeltilmisGirdi, simdi)
    expect(guncelOzet.zincir.uzunluk).toBe(9)
    expect(guncelOzet.zincir.hak).toBe(1)
    expect(guncelOzet.kalkanNotu).toBeNull()
  })
})
