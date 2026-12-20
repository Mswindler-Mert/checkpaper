import {
  gunAnahtariYap,
  TUM_HAFTA_GUNLERI,
  VARSAYILAN_AYARLAR,
  type Girdi,
  type HaftalikHedefPlani,
  type HayatEloGunKaydi,
} from '@checkpaper/core'
import { describe, expect, it } from 'vitest'

import {
  analizVerisiniHazirla,
  degisimMetni,
  degisimTonu,
  eloGrafikVerisi,
  eloUnvanEtiketi,
  haftalikHedefSatiri,
  haftalikIvmeEtiketi,
  uykuOzetMetinleri,
} from './analizMetni.ts'

const g = (s: string) => gunAnahtariYap(s)

function eloKaydi(tarih: string, elo: number): HayatEloGunKaydi {
  return {
    tarih: g(tarih),
    halka: 'tam',
    elo,
    degisim: 0,
  }
}

describe('eloUnvanEtiketi ve haftalikIvmeEtiketi', () => {
  it('tüm ELO unvanlarını Türkçe etiketlere çevirir', () => {
    expect(eloUnvanEtiketi('Baslangic')).toBe('Başlangıç')
    expect(eloUnvanEtiketi('Duzenli')).toBe('Düzenli')
    expect(eloUnvanEtiketi('Odakli')).toBe('Odaklı')
    expect(eloUnvanEtiketi('Usta')).toBe('Usta')
    expect(eloUnvanEtiketi('Efsane')).toBe('Efsane')
  })

  it('tüm haftalık seri ivmelerini Türkçe etiketlere çevirir', () => {
    expect(haftalikIvmeEtiketi('yukseliste')).toBe('Yükselişte')
    expect(haftalikIvmeEtiketi('korunuyor')).toBe('Seri korunuyor')
    expect(haftalikIvmeEtiketi('riskte')).toBe('Kritik eşik')
    expect(haftalikIvmeEtiketi('baslangic')).toBe('Yeni seri')
    expect(haftalikIvmeEtiketi('notr')).toBe('Haftalık hedef yok')
  })
})

describe('degisimMetni ve degisimTonu', () => {
  it('pozitif, negatif ve sıfır değerlerini doğru biçimlendirir', () => {
    expect(degisimMetni(14)).toBe('+14')
    expect(degisimMetni(-7)).toBe('-7')
    expect(degisimMetni(0)).toBe('0')

    expect(degisimTonu(14)).toBe('pozitif')
    expect(degisimTonu(-7)).toBe('negatif')
    expect(degisimTonu(0)).toBe('notr')
  })
})

describe('eloGrafikVerisi', () => {
  it('2 günden az veri varsa null döner', () => {
    expect(eloGrafikVerisi([])).toBeNull()
    expect(eloGrafikVerisi([eloKaydi('2026-12-10', 1010)])).toBeNull()
  })

  it('SVG polyline ve polygon koordinatlarını sınırların içinde üretir', () => {
    const seri = [
      eloKaydi('2026-12-10', 1000),
      eloKaydi('2026-12-11', 1020),
      eloKaydi('2026-12-12', 1040),
    ]
    const grafik = eloGrafikVerisi(seri, { genislik: 320, yukseklik: 84, dolgu: 8 })
    expect(grafik).not.toBeNull()
    expect(grafik!.gunSayisi).toBe(3)
    expect(grafik!.ilkTarih).toBe(g('2026-12-10'))
    expect(grafik!.sonTarih).toBe(g('2026-12-12'))
    expect(grafik!.minElo).toBe(990)
    expect(grafik!.maxElo).toBe(1050)
    expect(grafik!.noktalar[0]!.x).toBe(8)
    expect(grafik!.noktalar[2]!.x).toBe(312)
    // ELO arttıkça SVG Y koordinatı azalır (yukarı çıkar).
    expect(grafik!.noktalar[2]!.y).toBeLessThan(grafik!.noktalar[0]!.y)
    expect(grafik!.cizgi.split(' ')).toHaveLength(3)
    expect(grafik!.alan.startsWith('8.0,76.0 ')).toBe(true)
    expect(grafik!.alan.endsWith(' 312.0,76.0')).toBe(true)
  })

  it('sabit ELO değerlerinde NaN üretmeden orta hizada çizer', () => {
    const seri = [eloKaydi('2026-12-10', 1000), eloKaydi('2026-12-11', 1000)]
    const grafik = eloGrafikVerisi(seri, { genislik: 200, yukseklik: 100, dolgu: 10 })
    expect(grafik).not.toBeNull()
    expect(Number.isFinite(grafik!.noktalar[0]!.y)).toBe(true)
    expect(grafik!.noktalar[0]!.y).toBeCloseTo(50, 5)
    expect(grafik!.noktalar[1]!.y).toBeCloseTo(50, 5)
  })

  it('varsayılan olarak son 30 günü dilimler', () => {
    const seri = Array.from({ length: 45 }, (_, i) => {
      const gun = String((i % 28) + 1).padStart(2, '0')
      const ay = i < 28 ? '11' : '12'
      return eloKaydi(`2026-${ay}-${gun}`, 1000 + i)
    })
    const grafik = eloGrafikVerisi(seri)
    expect(grafik).not.toBeNull()
    expect(grafik!.gunSayisi).toBe(30)
    expect(grafik!.ilkTarih).toBe(seri[15]!.tarih)
    expect(grafik!.sonTarih).toBe(seri[44]!.tarih)
  })
})

describe('haftalikHedefSatiri', () => {
  const temelEnAz: HaftalikHedefPlani = {
    hedefId: 'h1',
    baslik: 'Antrenman',
    metrik: 'antrenman_sayisi',
    birim: 'adet',
    yon: 'en_az',
    arkaplandaGoster: true,
    mevcutDeger: 2,
    bugunkuKatki: 1,
    tamEsik: 4,
    bronzEsik: 3,
    sonuc: 'yok',
    kalanGunSayisi: 2,
    kalanTamMiktar: 2,
    kalanBronzMiktar: 1,
    bugunOnerilenKota: 2,
    bugunKalanKota: 1,
    bronzOnerilenKota: 1,
    kalanGuvenliButce: null,
    gunlukTavanButce: null,
    durum: 'kritik',
    kritikGun: true,
  }

  it('en_az hedef için bugünkü kota, katkı eki ve kritik rozetini üretir', () => {
    const satir = haftalikHedefSatiri(temelEnAz)
    expect(satir).toEqual({
      hedefId: 'h1',
      baslik: 'Antrenman',
      ilerlemeMetni: '2 / 4 adet',
      kotaEtiketi: 'Bugün önerilen kota:',
      kotaDegeri: '2 adet',
      kotaEkMetni: '(bugün kalan: 1 adet)',
      rozet: 'Kritik gün',
      ton: 'kritik',
    })
  })

  it('en_az hedefte bugünkü katkı 0 ise ek metin göstermez, tamamlandıysa rozet verir', () => {
    const satir = haftalikHedefSatiri({
      ...temelEnAz,
      mevcutDeger: 4,
      bugunkuKatki: 0,
      sonuc: 'tam',
      kalanTamMiktar: 0,
      kalanBronzMiktar: 0,
      bugunOnerilenKota: 0,
      bugunKalanKota: 0,
      bronzOnerilenKota: 0,
      durum: 'tamamlandi',
      kritikGun: false,
    })
    expect(satir.kotaEkMetni).toBeNull()
    expect(satir.rozet).toBe('Tamamlandı')
    expect(satir.ton).toBe('tamamlandi')
  })

  it('en_cok hedef için günlük tavan, kalan bütçe ve limit aşımı durumunu üretir', () => {
    const satir = haftalikHedefSatiri({
      ...temelEnAz,
      hedefId: 'h2',
      baslik: 'Haftalık Sosyal',
      metrik: 'sosyal_dk',
      birim: 'dk',
      yon: 'en_cok',
      tamEsik: 300,
      bronzEsik: 420,
      mevcutDeger: 340,
      bugunkuKatki: 60,
      sonuc: 'bronz',
      kalanTamMiktar: 0,
      kalanBronzMiktar: 80,
      kalanGuvenliButce: 0,
      gunlukTavanButce: 0,
      durum: 'limit_asildi',
      kritikGun: true,
    })
    expect(satir.ilerlemeMetni).toBe('340 / 300 dk')
    expect(satir.kotaEtiketi).toBe('Günlük güvenli tavan:')
    expect(satir.kotaDegeri).toBe('0 dk')
    expect(satir.kotaEkMetni).toBe('· Kalan bütçe: 0 dk')
    expect(satir.rozet).toBe('Haftalık limit aşıldı')
    expect(satir.ton).toBe('limit_asildi')
  })
})

describe('uykuOzetMetinleri', () => {
  it('yetersiz veride tire, yeterli veride puan ve dakika yazar', () => {
    expect(
      uykuOzetMetinleri({
        veriGunSayisi: 1,
        duzenlilikPuani: 0,
        ortalamaUykuDk: null,
        son7GunBorcDk: 0,
      }),
    ).toEqual({
      duzenlilik: '—',
      ortalamaUyku: '—',
      borc: '0 dk',
    })

    expect(
      uykuOzetMetinleri({
        veriGunSayisi: 5,
        duzenlilikPuani: 84,
        ortalamaUykuDk: 455,
        son7GunBorcDk: 40,
      }),
    ).toEqual({
      duzenlilik: '84/100',
      ortalamaUyku: '455 dk',
      borc: '40 dk',
    })
  })
})

describe('analizVerisiniHazirla', () => {
  it('tek girdi üzerinden elo, haftalık plan, korelasyon ve uyku verilerini üretir', () => {
    const girdi: Girdi = {
      ayarlar: VARSAYILAN_AYARLAR,
      hedefler: [
        {
          id: 'g-adim',
          baslik: 'Adım',
          metrik: 'adim',
          periyot: 'gunluk',
          yon: 'en_az',
          sira: 1,
          arkaplandaGoster: true,
          bitisTarihi: null,
        },
        {
          id: 'g-spor',
          baslik: 'Antrenman',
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
          hedefId: 'g-adim',
          gecerliBaslangic: g('2026-12-14'),
          tamEsik: 10000,
          bronzEsik: 5000,
          aktifGunler: TUM_HAFTA_GUNLERI,
        },
        {
          hedefId: 'g-spor',
          gecerliBaslangic: g('2026-12-14'),
          tamEsik: 4,
          bronzEsik: 3,
          aktifGunler: TUM_HAFTA_GUNLERI,
        },
      ],
      oturumlar: [],
      metrikler: [
        { tarih: g('2026-12-14'), metrik: 'adim', kaynak: 'health_connect', deger: 11000 },
        { tarih: g('2026-12-15'), metrik: 'adim', kaynak: 'health_connect', deger: 10500 },
        { tarih: g('2026-12-14'), metrik: 'uyku_dk', kaynak: 'health_connect', deger: 480 },
        { tarih: g('2026-12-15'), metrik: 'uyku_dk', kaynak: 'health_connect', deger: 450 },
      ],
      isaretler: [{ hedefId: 'g-spor', tarih: g('2026-12-15'), deger: 1, not: 'Push' }],
    }

    const sonuc = analizVerisiniHazirla(girdi, g('2026-12-16'))
    expect(sonuc.elo.zamanSerisi.length).toBeGreaterThanOrEqual(2)
    expect(sonuc.elo.guncelElo).toBeGreaterThan(1200)
    expect(sonuc.plan.hedefler).toHaveLength(1)
    expect(sonuc.plan.hedefler[0]!.baslik).toBe('Antrenman')
    expect(sonuc.uyku.veriGunSayisi).toBe(2)
    expect(sonuc.uyku.ortalamaUykuDk).toBe(465)
    expect(sonuc.korelasyon.anlamliBulgular).toEqual([])
  })
})
