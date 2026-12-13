import { describe, expect, it } from 'vitest'

import { acilisSayilari, acilisSayisi } from './acilis.ts'
import { gunAnahtariYap } from './gun.ts'
import { gunlukKartlariHesapla } from './ozet.ts'
import {
  TUM_HAFTA_GUNLERI,
  VARSAYILAN_AYARLAR,
  type Girdi,
  type Hedef,
  type Oturum,
} from './tipler.ts'
import { androidPaketAdi } from './uygulamalar.ts'

const g = (tarih: string) => gunAnahtariYap(tarih)
const ms = (iso: string) => Date.parse(iso)

const IG = 'com.instagram.android'

function oturum(uygulama: string | null, bas: string, bit: string): Oturum {
  return { kategori: 'sosyal', uygulama, baslangicMs: ms(bas), bitisMs: ms(bit) }
}

describe('acilisSayilari', () => {
  it('yalnizca verilen Android paket adinin oturumlarini sayar (web ve baska uygulama sayilmaz)', () => {
    const oturumlar = [
      oturum(IG, '2026-12-13T09:00:00Z', '2026-12-13T09:05:00Z'),
      oturum(IG, '2026-12-13T10:00:00Z', '2026-12-13T10:02:00Z'),
      oturum('instagram.com', '2026-12-13T11:00:00Z', '2026-12-13T11:30:00Z'),
      oturum('com.twitter.android', '2026-12-13T12:00:00Z', '2026-12-13T12:10:00Z'),
      oturum(null, '2026-12-13T13:00:00Z', '2026-12-13T13:10:00Z'),
    ]
    expect(acilisSayisi(oturumlar, IG, g('2026-12-13'), VARSAYILAN_AYARLAR)).toBe(2)
    expect(
      acilisSayisi(oturumlar, 'com.twitter.android', g('2026-12-13'), VARSAYILAN_AYARLAR),
    ).toBe(1)
    expect(acilisSayisi(oturumlar, IG, g('2026-12-12'), VARSAYILAN_AYARLAR)).toBe(0)
  })

  it('oturumu baslangicinin dustugu mantiksal gune (04:00 siniri) yazar', () => {
    // 03:59 (00:59Z) -> 12 Aralık günü; 04:00 (01:00Z) -> 13 Aralık günü.
    const oturumlar = [
      oturum(IG, '2026-12-13T00:59:00Z', '2026-12-13T01:20:00Z'),
      oturum(IG, '2026-12-13T01:00:00Z', '2026-12-13T01:10:00Z'),
    ]
    const harita = acilisSayilari(oturumlar, IG, VARSAYILAN_AYARLAR)
    expect(harita.get(g('2026-12-12'))).toBe(1)
    expect(harita.get(g('2026-12-13'))).toBe(1)
  })

  it('sifir sureli ve sonsuz zamanli oturumlari saymaz', () => {
    const oturumlar: Oturum[] = [
      oturum(IG, '2026-12-13T09:00:00Z', '2026-12-13T09:00:00Z'),
      { kategori: 'sosyal', uygulama: IG, baslangicMs: Number.NaN, bitisMs: 1 },
    ]
    expect(acilisSayilari(oturumlar, IG, VARSAYILAN_AYARLAR).size).toBe(0)
  })
})

describe('androidPaketAdi', () => {
  it('kanonik adi Android paket adina cevirir; karsiligi olmayanlar null doner', () => {
    expect(androidPaketAdi('instagram.com')).toBe(IG)
    expect(androidPaketAdi('x.com')).toBe('com.twitter.android')
    expect(androidPaketAdi('tiktok.com')).toBe('com.zhiliaoapp.musically')
    expect(androidPaketAdi('youtube.com')).toBe('com.google.android.youtube')
    expect(androidPaketAdi('chess-coach')).toBeNull()
    expect(androidPaketAdi('reddit.com')).toBeNull()
    expect(androidPaketAdi(null)).toBeNull()
    expect(androidPaketAdi(undefined)).toBeNull()
  })
})

describe('Kart.acilisSayisi', () => {
  const hedef = (id: string, metrik: string): Hedef => ({
    id,
    baslik: id,
    metrik,
    periyot: 'gunluk',
    yon: 'en_cok',
    sira: 0,
    arkaplandaGoster: true,
    bitisTarihi: null,
  })

  const girdiYap = (oturumlar: Oturum[]): Girdi => ({
    ayarlar: VARSAYILAN_AYARLAR,
    hedefler: [hedef('ig', 'instagram_dk'), hedef('sosyal', 'sosyal_dk')],
    surumler: ['ig', 'sosyal'].map((hedefId) => ({
      hedefId,
      gecerliBaslangic: g('2026-12-01'),
      tamEsik: 60,
      bronzEsik: 90,
      aktifGunler: TUM_HAFTA_GUNLERI,
    })),
    isaretler: [],
    metrikler: [],
    oturumlar,
  })

  it('Instagram kartinda Android acilis sayisini verir; toplam sosyal kartinda vermez', () => {
    const girdi = girdiYap([
      oturum(IG, '2026-12-13T09:00:00Z', '2026-12-13T09:05:00Z'),
      oturum(IG, '2026-12-13T10:00:00Z', '2026-12-13T10:02:00Z'),
      oturum(IG, '2026-12-13T11:00:00Z', '2026-12-13T11:02:00Z'),
    ])
    const kartlar = gunlukKartlariHesapla(g('2026-12-13'), g('2026-12-13'), girdi)
    expect(kartlar.find((k) => k.metrik === 'instagram_dk')?.acilisSayisi).toBe(3)
    expect(kartlar.find((k) => k.metrik === 'sosyal_dk')).not.toHaveProperty('acilisSayisi')
  })

  it('Android oturumu olan ama o gun acmayan icin 0, hic Android oturumu yoksa alan yok', () => {
    const android = girdiYap([oturum(IG, '2026-12-12T09:00:00Z', '2026-12-12T09:05:00Z')])
    const kart = gunlukKartlariHesapla(g('2026-12-13'), g('2026-12-13'), android).find(
      (k) => k.metrik === 'instagram_dk',
    )
    expect(kart?.acilisSayisi).toBe(0)

    const yalnizcaWeb = girdiYap([
      oturum('instagram.com', '2026-12-13T09:00:00Z', '2026-12-13T09:30:00Z'),
    ])
    const webKart = gunlukKartlariHesapla(g('2026-12-13'), g('2026-12-13'), yalnizcaWeb).find(
      (k) => k.metrik === 'instagram_dk',
    )
    expect(webKart).not.toHaveProperty('acilisSayisi')
  })
})
