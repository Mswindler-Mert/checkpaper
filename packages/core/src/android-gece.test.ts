// M5b doğrulaması: Android'den gelen oturumlarla gece kuralı (`sosyal_gece_dk`) uçtan uca.
// Android paket adları (`com.instagram.android`) Heatmap'in alan adlarıyla (`instagram.com`) aynı uygulama
// sayılır; 23:00 ile gün sınırı (04:00) arası ölçülür, çok cihazlı örtüşme bir kez sayılır.
import { describe, expect, it } from 'vitest'

import { gunAnahtariYap } from './gun.ts'
import { gunlukKartlariHesapla } from './ozet.ts'
import {
  TUM_HAFTA_GUNLERI,
  VARSAYILAN_AYARLAR,
  type Girdi,
  type Hedef,
  type Oturum,
} from './tipler.ts'

const g = (tarih: string) => gunAnahtariYap(tarih)
const ms = (iso: string) => Date.parse(iso)

const GECE: Hedef = {
  id: 'gece',
  baslik: 'Gece sosyal medya',
  metrik: 'sosyal_gece_dk',
  periyot: 'gunluk',
  yon: 'en_cok',
  sira: 1,
  arkaplandaGoster: true,
  bitisTarihi: null,
}

function girdi(oturumlar: Oturum[]): Girdi {
  return {
    ayarlar: { ...VARSAYILAN_AYARLAR },
    hedefler: [GECE],
    surumler: [
      {
        hedefId: 'gece',
        gecerliBaslangic: g('2026-12-01'),
        tamEsik: 0,
        bronzEsik: 10,
        aktifGunler: [...TUM_HAFTA_GUNLERI],
      },
    ],
    isaretler: [],
    metrikler: [],
    oturumlar,
  }
}

const sosyal = (uygulama: string, bas: string, bit: string): Oturum => ({
  kategori: 'sosyal',
  uygulama,
  baslangicMs: ms(bas),
  bitisMs: ms(bit),
})

// İstanbul UTC+3: 23:00 = 20:00Z, 04:00 = 01:00Z.
function kart(oturumlar: Oturum[], gun = '2026-12-14') {
  const kartlar = gunlukKartlariHesapla(g(gun), g('2026-12-20'), girdi(oturumlar))
  const k = kartlar.find((x) => x.hedefId === 'gece')
  if (!k) throw new Error('gece kartı yok')
  return k
}

describe('sosyal_gece_dk: Android oturumlarıyla uçtan uca', () => {
  it('gün içi (23:00 öncesi) kullanım gece kuralına sayılmaz ve tam verir', () => {
    const k = kart([
      sosyal('com.instagram.android', '2026-12-14T08:00:00Z', '2026-12-14T09:00:00Z'),
    ])
    expect(k.deger).toBe(0)
    expect(k.sonuc).toBe('tam')
  })

  it('23:00 sonrası 8 dk bronz, 20 dk yok', () => {
    expect(
      kart([sosyal('com.instagram.android', '2026-12-14T20:30:00Z', '2026-12-14T20:38:00Z')]),
    ).toMatchObject({ deger: 8, sonuc: 'bronz' })
    expect(
      kart([sosyal('com.instagram.android', '2026-12-14T20:30:00Z', '2026-12-14T20:50:00Z')]),
    ).toMatchObject({ deger: 20, sonuc: 'yok' })
  })

  it('gece yarısından sonra (00:00-04:00) önceki mantıksal güne yazılır', () => {
    // 2026-12-15 01:00 yerel = 2026-12-14T22:00Z: mantıksal gün 2026-12-14
    const oturumlar = [
      sosyal('com.twitter.android', '2026-12-14T22:00:00Z', '2026-12-14T22:06:00Z'),
    ]
    expect(kart(oturumlar, '2026-12-14')).toMatchObject({ deger: 6, sonuc: 'bronz' })
    // O mantıksal günde hiç oturum telemetrisi yok: değer yok (K1), sonuç 'yok'.
    expect(kart(oturumlar, '2026-12-15')).toMatchObject({ deger: undefined, sonuc: 'yok' })
  })

  it('04:00 sınırını aşan oturum bölünür: 04:00 öncesi gece, sonrası ertesi güne ve gece sayılmaz', () => {
    // 03:55-04:15 yerel = 00:55Z-01:15Z
    const oturumlar = [
      sosyal('com.instagram.android', '2026-12-14T00:55:00Z', '2026-12-14T01:15:00Z'),
    ]
    expect(kart(oturumlar, '2026-12-13')).toMatchObject({ deger: 5, sonuc: 'bronz' })
    expect(kart(oturumlar, '2026-12-14')).toMatchObject({ deger: 0, sonuc: 'tam' })
  })

  it('Android ve Heatmap aynı anda aynı uygulamayı ölçerse süre bir kez sayılır', () => {
    const k = kart([
      sosyal('com.instagram.android', '2026-12-14T20:10:00Z', '2026-12-14T20:20:00Z'),
      sosyal('instagram.com', '2026-12-14T20:15:00Z', '2026-12-14T20:25:00Z'),
    ])
    expect(k.deger).toBe(15)
    expect(k.sonuc).toBe('yok')
  })

  it('farklı uygulamalar (Instagram + X) ardışıksa toplanır, kategori dışı YouTube sayılmaz', () => {
    const k = kart([
      sosyal('com.instagram.android', '2026-12-14T20:10:00Z', '2026-12-14T20:14:00Z'),
      sosyal('com.twitter.android', '2026-12-14T20:20:00Z', '2026-12-14T20:25:00Z'),
      {
        kategori: 'diger',
        uygulama: 'com.google.android.youtube',
        baslangicMs: ms('2026-12-14T20:30:00Z'),
        bitisMs: ms('2026-12-14T21:30:00Z'),
      },
    ])
    expect(k.deger).toBe(9)
    expect(k.sonuc).toBe('bronz')
  })
})
