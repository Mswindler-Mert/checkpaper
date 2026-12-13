import { describe, expect, it } from 'vitest'

import { gunDegerCozumu, haftaDegerCozumu } from './deger.ts'
import { esikDegerlendirMs, kartDegeriBicimlendir } from './degerlendirme.ts'
import { gecePenceresiMs, gunAnahtariYap, gunPenceresiMs } from './gun.ts'
import {
  DAKIKA_MS,
  araliklariBirlestir,
  birlesikSureMs,
  oturumlariGunlereDilimle,
} from './oturum.ts'
import { durumOzeti } from './ozet.ts'
import {
  TUM_HAFTA_GUNLERI,
  VARSAYILAN_AYARLAR,
  type Girdi,
  type Hedef,
  type Oturum,
} from './tipler.ts'

const g = (tarih: string) => gunAnahtariYap(tarih)
const ms = (iso: string) => Date.parse(iso)

function hedefYap(
  id: string,
  metrik: string,
  yon: 'en_az' | 'en_cok',
  periyot: 'gunluk' | 'haftalik' = 'gunluk',
): Hedef {
  return {
    id,
    baslik: id,
    metrik,
    periyot,
    yon,
    sira: 10,
    arkaplandaGoster: true,
    bitisTarihi: null,
  }
}

describe('araliklariBirlestir ve birlesikSureMs', () => {
  it('bos, ters ve sifir uzunluklu araliklari eler', () => {
    expect(araliklariBirlestir([])).toEqual([])
    expect(
      araliklariBirlestir([
        { baslangicMs: 1000, bitisMs: 1000 },
        { baslangicMs: 2000, bitisMs: 1500 },
        { baslangicMs: Number.NaN, bitisMs: 3000 },
      ]),
    ).toEqual([])
    expect(birlesikSureMs([])).toBe(0)
  })

  it('sirasiz, kismi ortusen, ic ice ve uc uca bitisik araliklari tek kez sayar', () => {
    const sonuc = araliklariBirlestir([
      { baslangicMs: 30 * DAKIKA_MS, bitisMs: 45 * DAKIKA_MS }, // bitişik parça 2
      { baslangicMs: 10 * DAKIKA_MS, bitisMs: 25 * DAKIKA_MS }, // kısmi örtüşen 1
      { baslangicMs: 60 * DAKIKA_MS, bitisMs: 70 * DAKIKA_MS }, // ayrık
      { baslangicMs: 15 * DAKIKA_MS, bitisMs: 30 * DAKIKA_MS }, // kısmi örtüşen 2 + 30'da bitişik
      { baslangicMs: 12 * DAKIKA_MS, bitisMs: 18 * DAKIKA_MS }, // tamamen içeride
    ])

    expect(sonuc).toEqual([
      { baslangicMs: 10 * DAKIKA_MS, bitisMs: 45 * DAKIKA_MS },
      { baslangicMs: 60 * DAKIKA_MS, bitisMs: 70 * DAKIKA_MS },
    ])
    expect(birlesikSureMs(sonuc)).toBe(45 * DAKIKA_MS)
  })
})

describe('gunPenceresiMs, gecePenceresiMs ve mantiksal gun kesimi', () => {
  it('ardisik mantiksal gunler bosluksuz ve ortusmesiz birlesir (DST gecisi dahil)', () => {
    const p1 = gunPenceresiMs(g('2026-12-12'), VARSAYILAN_AYARLAR)
    const p2 = gunPenceresiMs(g('2026-12-13'), VARSAYILAN_AYARLAR)
    // 2026-12-12 04:00+03 = 01:00Z
    expect(new Date(p1.baslangicMs).toISOString()).toBe('2026-12-12T01:00:00.000Z')
    expect(p1.bitisMs).toBe(p2.baslangicMs)
    expect(p1.bitisMs - p1.baslangicMs).toBe(24 * 60 * DAKIKA_MS)

    // DST ileri ve geri geçiş günleri (Europe/Berlin)
    const berlin = { gunBaslangici: '04:00', saatDilimi: 'Europe/Berlin' }
    const ileriOnce = gunPenceresiMs(g('2026-03-28'), berlin)
    const ileriGun = gunPenceresiMs(g('2026-03-29'), berlin)
    expect(ileriOnce.bitisMs).toBe(ileriGun.baslangicMs)
    expect(ileriOnce.bitisMs - ileriOnce.baslangicMs).toBe(23 * 60 * DAKIKA_MS)

    const geriOnce = gunPenceresiMs(g('2026-10-24'), berlin)
    const geriGun = gunPenceresiMs(g('2026-10-25'), berlin)
    expect(geriOnce.bitisMs).toBe(geriGun.baslangicMs)
    expect(geriOnce.bitisMs - geriOnce.baslangicMs).toBe(25 * 60 * DAKIKA_MS)
  })

  it('04:00 gun sinirini asan oturumu iki mantiksal gune tam sinirdan boler', () => {
    // 2026-12-13 03:30+03 (00:30Z) -> 04:45+03 (01:45Z):
    // 12 Aralık mantıksal gününe 30 dk, 13 Aralık mantıksal gününe 45 dk düşmeli.
    const oturumlar: Oturum[] = [
      {
        kategori: 'ders',
        uygulama: null,
        baslangicMs: ms('2026-12-13T00:30:00.000Z'),
        bitisMs: ms('2026-12-13T01:45:00.000Z'),
      },
    ]

    const dilimler = oturumlariGunlereDilimle(oturumlar, VARSAYILAN_AYARLAR)
    expect(dilimler.get(g('2026-12-12'))).toEqual([
      {
        kategori: 'ders',
        kanonikUygulama: null,
        baslangicMs: ms('2026-12-13T00:30:00.000Z'),
        bitisMs: ms('2026-12-13T01:00:00.000Z'),
      },
    ])
    expect(dilimler.get(g('2026-12-13'))).toEqual([
      {
        kategori: 'ders',
        kanonikUygulama: null,
        baslangicMs: ms('2026-12-13T01:00:00.000Z'),
        bitisMs: ms('2026-12-13T01:45:00.000Z'),
      },
    ])
  })

  it('tam 04:00:00.000 aninda biten oturum ertesi gune bos dilim tasirmaz', () => {
    const dilimler = oturumlariGunlereDilimle(
      [
        {
          kategori: 'ders',
          uygulama: null,
          baslangicMs: ms('2026-12-13T00:30:00.000Z'),
          bitisMs: ms('2026-12-13T01:00:00.000Z'),
        },
      ],
      VARSAYILAN_AYARLAR,
    )
    expect(dilimler.has(g('2026-12-12'))).toBe(true)
    expect(dilimler.has(g('2026-12-13'))).toBe(false)
  })

  it('gece penceresi [23:00, 04:00) araligini verir ve 22:45-23:20 oturumunu 20 dk olarak kirpar', () => {
    const gp = gecePenceresiMs(g('2026-12-13'), VARSAYILAN_AYARLAR)
    expect(new Date(gp.baslangicMs).toISOString()).toBe('2026-12-13T20:00:00.000Z') // 23:00+03
    expect(new Date(gp.bitisMs).toISOString()).toBe('2026-12-14T01:00:00.000Z') // 04:00+03

    const sosyalHedef = hedefYap('s', 'sosyal_dk', 'en_cok')
    const geceHedef = hedefYap('sg', 'sosyal_gece_dk', 'en_cok')

    const girdi: Girdi = {
      ayarlar: VARSAYILAN_AYARLAR,
      hedefler: [sosyalHedef, geceHedef],
      surumler: [],
      isaretler: [],
      metrikler: [],
      oturumlar: [
        // 22:45+03 (19:45Z) - 23:20+03 (20:20Z): toplam 35 dk, gece penceresinde 20 dk
        {
          kategori: 'sosyal',
          uygulama: 'instagram.com',
          baslangicMs: ms('2026-12-13T19:45:00Z'),
          bitisMs: ms('2026-12-13T20:20:00Z'),
        },
        // 01:10+03 (22:10Z) - 01:25+03 (22:25Z): aynı mantıksal günün gecesinde 15 dk daha
        {
          kategori: 'sosyal',
          uygulama: 'x.com',
          baslangicMs: ms('2026-12-13T22:10:00Z'),
          bitisMs: ms('2026-12-13T22:25:00Z'),
        },
      ],
    }

    expect(gunDegerCozumu(sosyalHedef, g('2026-12-13'), girdi).sureMs).toBe(50 * DAKIKA_MS)
    expect(gunDegerCozumu(geceHedef, g('2026-12-13'), girdi).sureMs).toBe(35 * DAKIKA_MS)
  })
})

describe('capraz cihaz paket/alan adi birlesimi ve yeni metrikler (K2)', () => {
  it('PC ve Android oturumlarini ayni kanonik uygulamada cift saymadan birlestirir', () => {
    const ig = hedefYap('ig', 'instagram_dk', 'en_cok')
    const x = hedefYap('x', 'x_dk', 'en_cok')
    const tt = hedefYap('tt', 'tiktok_dk', 'en_cok')
    const yt = hedefYap('yt', 'youtube_dk', 'en_cok')
    const sosyal = hedefYap('sosyal', 'sosyal_dk', 'en_cok')
    const sosyalAlias = hedefYap('sosyal2', 'sosyal_medya_dk', 'en_cok')
    const ders = hedefYap('ders', 'ders_dk', 'en_az')
    const satranc = hedefYap('satranc', 'satranc_dk', 'en_az')

    const girdi: Girdi = {
      ayarlar: VARSAYILAN_AYARLAR,
      hedefler: [ig, x, tt, yt, sosyal, sosyalAlias, ders, satranc],
      surumler: [],
      isaretler: [],
      metrikler: [],
      oturumlar: [
        // Instagram: PC 12:00-12:20 + Android 12:10-12:30 -> birleşim 30 dk
        {
          kategori: 'sosyal',
          uygulama: 'instagram.com',
          baslangicMs: ms('2026-12-13T09:00:00Z'),
          bitisMs: ms('2026-12-13T09:20:00Z'),
        },
        {
          kategori: 'sosyal',
          uygulama: 'com.instagram.android',
          baslangicMs: ms('2026-12-13T09:10:00Z'),
          bitisMs: ms('2026-12-13T09:30:00Z'),
        },
        // X: Android 12:20-12:40 -> x_dk = 20 dk; sosyal_dk Instagram ile örtüştüğü için toplam 40 dk!
        {
          kategori: 'sosyal',
          uygulama: 'com.twitter.android',
          baslangicMs: ms('2026-12-13T09:20:00Z'),
          bitisMs: ms('2026-12-13T09:40:00Z'),
        },
        // TikTok: 15:00-15:10 -> 10 dk
        {
          kategori: 'sosyal',
          uygulama: 'com.zhiliaoapp.musically',
          baslangicMs: ms('2026-12-13T12:00:00Z'),
          bitisMs: ms('2026-12-13T12:10:00Z'),
        },
        // YouTube ders videosu (kategori = 'ders'): ders_dk ve youtube_dk'ya girer, sosyal_dk'yi şişirmez!
        {
          kategori: 'ders',
          uygulama: 'youtube.com',
          baslangicMs: ms('2026-12-13T14:00:00Z'),
          bitisMs: ms('2026-12-13T15:00:00Z'),
        },
        // Chess Coach + Lichess örtüşen 10 dk ile birlikte toplam 35 dk satranç
        {
          kategori: 'satranc',
          uygulama: 'chess-coach',
          baslangicMs: ms('2026-12-13T16:00:00Z'),
          bitisMs: ms('2026-12-13T16:25:00Z'),
        },
        {
          kategori: 'satranc',
          uygulama: 'lichess.org',
          baslangicMs: ms('2026-12-13T16:15:00Z'),
          bitisMs: ms('2026-12-13T16:35:00Z'),
        },
      ],
    }

    const gun = g('2026-12-13')
    expect(gunDegerCozumu(ig, gun, girdi).deger).toBe(30)
    expect(gunDegerCozumu(x, gun, girdi).deger).toBe(20)
    expect(gunDegerCozumu(tt, gun, girdi).deger).toBe(10)
    expect(gunDegerCozumu(yt, gun, girdi).deger).toBe(60)
    expect(gunDegerCozumu(sosyal, gun, girdi).deger).toBe(50) // 12:00-12:40 (40) + 15:00-15:10 (10)
    expect(gunDegerCozumu(sosyalAlias, gun, girdi).deger).toBe(50)
    expect(gunDegerCozumu(ders, gun, girdi).deger).toBe(60)
    expect(gunDegerCozumu(satranc, gun, girdi).deger).toBe(35)
  })
})

describe('K1 telemetri varligi, diger kategorisi ve devam eden gun davranisi', () => {
  const ders = hedefYap('ders', 'ders_dk', 'en_az')
  const gece = hedefYap('gece', 'sosyal_gece_dk', 'en_cok')

  it('diger oturumu olan gunde eslesmeyen sosyal metrikler 0 doner; hic oturum olmayan gunde undefined kalir', () => {
    const girdi: Girdi = {
      ayarlar: VARSAYILAN_AYARLAR,
      hedefler: [ders, gece],
      surumler: [
        {
          hedefId: 'ders',
          gecerliBaslangic: g('2026-12-11'),
          tamEsik: 60,
          bronzEsik: 30,
          aktifGunler: TUM_HAFTA_GUNLERI,
        },
        {
          hedefId: 'gece',
          gecerliBaslangic: g('2026-12-11'),
          tamEsik: 0,
          bronzEsik: 10,
          aktifGunler: TUM_HAFTA_GUNLERI,
        },
      ],
      isaretler: [],
      metrikler: [],
      oturumlar: [
        // 11 Aralık: hiç oturum yok -> gece = undefined ('yok'), senkron kapalıyken bedava halka verilmez
        // 12 Aralık: PC'de ders + diger var, gece sosyal yok -> gece = 0 ('tam'), ders = 90 ('tam')
        {
          kategori: 'ders',
          uygulama: null,
          baslangicMs: ms('2026-12-12T10:00:00Z'),
          bitisMs: ms('2026-12-12T11:30:00Z'),
        },
        // 13 Aralık (bugün, gün sürüyor): yalnızca 15 dk 'diger' PC kullanımı var
        {
          kategori: 'diger',
          uygulama: null,
          baslangicMs: ms('2026-12-13T08:00:00Z'),
          bitisMs: ms('2026-12-13T08:15:00Z'),
        },
      ],
    }

    expect(gunDegerCozumu(gece, g('2026-12-11'), girdi).deger).toBeUndefined()
    expect(gunDegerCozumu(gece, g('2026-12-12'), girdi)).toMatchObject({
      deger: 0,
      sureMs: 0,
      manuel: false,
    })

    // 13 Aralık bugün sürerken: ders = 0 ('yok'), gece = 0 ('tam', kesin: false).
    // Bugün henüz halkasız olduğu için 12 Aralık'taki 1 günlük zinciri kırmaz!
    const ozet = durumOzeti(girdi, new Date('2026-12-13T12:00:00Z'))
    expect(ozet.zincir.uzunluk).toBe(1)
    expect(ozet.zincir.bugunDahil).toBe(false)
    const geceKarti = ozet.gunlukKartlar.find((k) => k.hedefId === 'gece')
    expect(geceKarti).toMatchObject({ deger: 0, sonuc: 'tam', kesin: false })
  })

  it('manuel isaret oturum birlesim degerini tamamen gecersiz kilar', () => {
    const girdi: Girdi = {
      ayarlar: VARSAYILAN_AYARLAR,
      hedefler: [gece],
      surumler: [],
      isaretler: [{ hedefId: 'gece', tarih: g('2026-12-12'), deger: 0, not: 'misafir' }],
      metrikler: [],
      oturumlar: [
        {
          kategori: 'sosyal',
          uygulama: 'instagram.com',
          baslangicMs: ms('2026-12-12T20:10:00Z'),
          bitisMs: ms('2026-12-12T20:40:00Z'),
        },
      ],
    }

    expect(gunDegerCozumu(gece, g('2026-12-12'), girdi)).toEqual({
      deger: 0,
      sureMs: 0,
      manuel: true,
      not: 'misafir',
    })
  })
})

describe('K5 toplamMs tam sayi esik karsilastirmasi ve yone duyarli kart bicimlendirmesi', () => {
  it('haftalik dk toplaminda 6 x 10 sn (6 x 1/6 dk) kayan nokta kaybi olmadan tam 1 dk esigini gecer', () => {
    const haftalikDers = hedefYap('hd', 'ders_dk', 'en_az', 'haftalik')
    const gunler = [
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
    ]
    const girdi: Girdi = {
      ayarlar: VARSAYILAN_AYARLAR,
      hedefler: [haftalikDers],
      surumler: [
        {
          hedefId: 'hd',
          gecerliBaslangic: g('2026-12-07'),
          tamEsik: 1,
          bronzEsik: null,
          aktifGunler: TUM_HAFTA_GUNLERI,
        },
      ],
      isaretler: [],
      metrikler: [],
      oturumlar: gunler.map((t) => ({
        kategori: 'ders',
        uygulama: null,
        baslangicMs: ms(`${t}T10:00:00.000Z`),
        bitisMs: ms(`${t}T10:00:10.000Z`), // 10_000 ms = 1/6 dk
      })),
    }

    const cozum = haftaDegerCozumu(haftalikDers, g('2026-12-07'), girdi)
    expect(cozum.sureMs).toBe(60_000)
    expect(esikDegerlendirMs('en_az', { tamEsik: 1, bronzEsik: null }, cozum.sureMs)).toBe('tam')
  })

  it('23:00 sonrasi 45 sn sosyal medyayi 0 dk saymaz: sonuc bronz ve gosterim <1 olur', () => {
    const sureMs = 45_000
    const surum = { tamEsik: 0, bronzEsik: 10 }
    expect(esikDegerlendirMs('en_cok', surum, sureMs)).toBe('bronz')
    expect(
      kartDegeriBicimlendir({
        deger: sureMs / DAKIKA_MS,
        sureMs,
        birim: 'dk',
        yon: 'en_cok',
        tamEsik: 0,
        bronzEsik: 10,
      }),
    ).toBe('<1')
  })

  it('59.7 dk ve 60.2 dk sinirlarinda hedef durumuyla celismeyen metin uretir', () => {
    // en_az 60 dk hedefte 59.7 dk (3_582_000 ms) henüz başarısızdır -> '60' değil '59' gösterilir
    expect(esikDegerlendirMs('en_az', { tamEsik: 60, bronzEsik: 30 }, 3_582_000)).toBe('bronz')
    expect(
      kartDegeriBicimlendir({
        deger: 59.7,
        sureMs: 3_582_000,
        birim: 'dk',
        yon: 'en_az',
        tamEsik: 60,
        bronzEsik: 30,
      }),
    ).toBe('59')

    // en_cok 60 dk hedefte 59.7 dk geçerlidir ('tam') -> '60' (<= 60 ile tutarlı)
    expect(esikDegerlendirMs('en_cok', { tamEsik: 60, bronzEsik: 90 }, 3_582_000)).toBe('tam')
    expect(
      kartDegeriBicimlendir({
        deger: 59.7,
        sureMs: 3_582_000,
        birim: 'dk',
        yon: 'en_cok',
        tamEsik: 60,
        bronzEsik: 90,
      }),
    ).toBe('60')

    // en_cok 60 dk hedefte 60.2 dk (3_612_000 ms) limiti aşmıştır ('bronz') -> '60' değil '61' gösterilir
    expect(esikDegerlendirMs('en_cok', { tamEsik: 60, bronzEsik: 90 }, 3_612_000)).toBe('bronz')
    expect(
      kartDegeriBicimlendir({
        deger: 60.2,
        sureMs: 3_612_000,
        birim: 'dk',
        yon: 'en_cok',
        tamEsik: 60,
        bronzEsik: 90,
      }),
    ).toBe('61')

    // Veri yok, sıfır ve adım metrikleri
    expect(
      kartDegeriBicimlendir({
        deger: undefined,
        birim: 'dk',
        yon: 'en_az',
        tamEsik: 30,
        bronzEsik: 10,
      }),
    ).toBe('—')
    expect(
      kartDegeriBicimlendir({
        deger: 0,
        sureMs: 0,
        birim: 'dk',
        yon: 'en_cok',
        tamEsik: 0,
        bronzEsik: 10,
      }),
    ).toBe('0')
    expect(
      kartDegeriBicimlendir({
        deger: 7340,
        birim: 'adım',
        yon: 'en_az',
        tamEsik: 10000,
        bronzEsik: 5000,
      }),
    ).toBe((7340).toLocaleString('tr-TR'))
  })
})
