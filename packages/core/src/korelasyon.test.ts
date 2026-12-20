import { describe, expect, it } from 'vitest'

import { gunAnahtariYap, gunEkle } from './gun.ts'
import {
  korelasyonAnaliziHesapla,
  uykuDuzenliligiHesapla,
  uykuSeansiniGuneAta,
  type UykuSeansi,
} from './korelasyon.ts'
import { VARSAYILAN_AYARLAR, type Girdi, type GunlukMetrik, type Oturum } from './tipler.ts'

const g = (tarih: string) => gunAnahtariYap(tarih)

/** Europe/Istanbul (+03:00) duvar saatinden epoch ms üretir. */
function istMs(tarih: string, saatDakika: string): number {
  return new Date(`${tarih}T${saatDakika}:00+03:00`).getTime()
}

describe('uykuSeansiniGuneAta ve uykuDuzenliligiHesapla', () => {
  it('23:00 akşam ve 00:00-04:00 gece başlayan uykuları uyanma gününe bağlar', () => {
    const erkenYatis: UykuSeansi = {
      baslangicMs: istMs('2026-12-14', '23:15'),
      bitisMs: istMs('2026-12-15', '07:15'),
    }
    const geceYarisiSonrasi: UykuSeansi = {
      baslangicMs: istMs('2026-12-16', '01:30'),
      bitisMs: istMs('2026-12-16', '08:30'),
    }

    expect(uykuSeansiniGuneAta(erkenYatis)).toBe('2026-12-15')
    expect(uykuSeansiniGuneAta(geceYarisiSonrasi)).toBe('2026-12-16')
  })

  it('ana uyku + şekerlemeyi toplar, 7 günlük borcu ve düzenlilik puanını hesaplar', () => {
    const seanslar: UykuSeansi[] = []
    const bas = g('2026-12-08')
    for (let i = 0; i < 7; i += 1) {
      const oncekiAkşam = gunEkle(bas, i - 1)
      const uyanmaGunu = gunEkle(bas, i)
      // Her gece 23:30 -> 06:30 = 420 dk (7 saat) ana uyku -> günde 30 dk borç
      seanslar.push({
        baslangicMs: istMs(oncekiAkşam, '23:30'),
        bitisMs: istMs(uyanmaGunu, '06:30'),
      })
    }
    // Son gün öğleden sonra 30 dk şekerleme ekle -> toplam borç 210 - 30 = 180 dk
    seanslar.push({
      baslangicMs: istMs('2026-12-14', '14:00'),
      bitisMs: istMs('2026-12-14', '14:30'),
    })

    const sonuc = uykuDuzenliligiHesapla(seanslar, { bugun: g('2026-12-14') })
    const sonGun = sonuc.gunlukler.find((x) => x.tarih === '2026-12-14')

    expect(sonGun).toMatchObject({
      anaUykuDk: 420,
      sekerlemeDk: 30,
      toplamUykuDk: 450,
    })
    expect(sonuc.son7GunBorcDk).toBe(180)
    expect(sonuc.duzenlilikPuani).toBeGreaterThanOrEqual(85)
    expect(sonuc.duzenlilikPuani).toBeLessThanOrEqual(100)
  })
})

describe('korelasyonAnaliziHesapla', () => {
  it('minGun (7) altındaki örneklemlerde gürültülü korelasyon üretmez', () => {
    const azVeri: Girdi = {
      ayarlar: { ...VARSAYILAN_AYARLAR },
      hedefler: [],
      surumler: [],
      isaretler: [],
      metrikler: [
        { tarih: g('2026-12-01'), metrik: 'uyku_dk', kaynak: 'health_connect', deger: 480 },
        { tarih: g('2026-12-02'), metrik: 'uyku_dk', kaynak: 'health_connect', deger: 360 },
      ],
      oturumlar: [
        {
          kategori: 'ders',
          uygulama: null,
          baslangicMs: istMs('2026-12-01', '10:00'),
          bitisMs: istMs('2026-12-01', '14:00'),
        },
        {
          kategori: 'ders',
          uygulama: null,
          baslangicMs: istMs('2026-12-02', '10:00'),
          bitisMs: istMs('2026-12-02', '11:00'),
        },
      ],
    }

    const sonuc = korelasyonAnaliziHesapla(azVeri)
    expect(sonuc.anlamliBulgular).toEqual([])
    const uykuDers = sonuc.bulgular.find((b) => b.anahtar === 'uyku_ders_ayni_gun')
    expect(uykuDers).toMatchObject({
      orneklemSayisi: 2,
      yeterliVeri: false,
      pearsonR: null,
    })
  })

  it('aynı gün (uyku->ders, adım->uyku) ve ertesi gün gecikmeli (gece sosyal->ders/uyku) ilişkileri bulur', () => {
    const metrikler: GunlukMetrik[] = []
    const oturumlar: Oturum[] = []
    const bas = g('2026-12-01')

    // 10 günlük belirgin desen:
    // Çift indeksli gecelerde gece sosyal medya 0 dk -> ertesi gün iyi uyku (480 dk), çok adım (11000), yüksek ders (240 dk)
    // Tek indeksli gecelerde gece sosyal medya 60 dk (23:15-00:15) -> ertesi gün az uyku (340 dk), az adım (4000), düşük ders (90 dk)
    for (let i = 0; i < 10; i += 1) {
      const gun = gunEkle(bas, i)
      const oncekiGeceSosyalYuksek = i > 0 && (i - 1) % 2 === 1
      const uykuDk = oncekiGeceSosyalYuksek ? 340 : 480
      const adim = oncekiGeceSosyalYuksek ? 4000 : 11000
      const dersDk = oncekiGeceSosyalYuksek ? 90 : 240

      metrikler.push(
        { tarih: gun, metrik: 'uyku_dk', kaynak: 'health_connect', deger: uykuDk },
        { tarih: gun, metrik: 'adim', kaynak: 'health_connect', deger: adim },
      )

      // Gündüz ders oturumu
      oturumlar.push({
        kategori: 'ders',
        uygulama: null,
        baslangicMs: istMs(gun, '10:00'),
        bitisMs: istMs(gun, '10:00') + dersDk * 60_000,
      })

      // Bu gecenin sosyal medya oturumu (tek indeksli günlerde 60 dk, çift indeksli günlerde gündüz kısa başka oturum ki telemetri varlığı K1 sağlansın)
      if (i % 2 === 1) {
        oturumlar.push({
          kategori: 'sosyal',
          uygulama: 'instagram.com',
          baslangicMs: istMs(gun, '23:15'),
          bitisMs: istMs(gun, '23:15') + 60 * 60_000,
        })
      }
    }

    const girdi: Girdi = {
      ayarlar: { ...VARSAYILAN_AYARLAR },
      hedefler: [],
      surumler: [],
      isaretler: [],
      metrikler,
      oturumlar,
    }

    const sonuc = korelasyonAnaliziHesapla(girdi)
    expect(sonuc.anlamliBulgular.length).toBe(4)

    const uykuDers = sonuc.bulgular.find((b) => b.anahtar === 'uyku_ders_ayni_gun')
    expect(uykuDers?.pearsonR).toBeGreaterThan(0.9)
    expect(uykuDers?.yuzdeFark).toBeGreaterThan(100)
    expect(uykuDers?.aciklama).toContain('ders süren ortalama')

    const geceErtesiDers = sonuc.bulgular.find((b) => b.anahtar === 'gece_sosyal_ertesi_ders')
    expect(geceErtesiDers?.pearsonR).toBeLessThan(-0.9)
    expect(geceErtesiDers?.yuzdeFark).toBeLessThan(-50)
    expect(geceErtesiDers?.aciklama).toContain('düşüyor')

    const geceErtesiUyku = sonuc.bulgular.find((b) => b.anahtar === 'gece_sosyal_ertesi_uyku')
    expect(geceErtesiUyku?.pearsonR).toBeLessThan(-0.9)
    expect(geceErtesiUyku?.aciklama).toContain('kısalıyor')
  })
})
