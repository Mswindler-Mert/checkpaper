import { describe, expect, it } from 'vitest'

import vakaMetni from '../../../android/app/src/test/resources/tasma_vakalari.json?raw'

import { gunAnahtariYap, type GunAnahtari } from './gun.ts'
import { hayatEloHesapla } from './hayatElo.ts'
import { DAKIKA_MS, birlesikSureMs, oturumlariGunlereDilimle } from './oturum.ts'
import { durumOzeti } from './ozet.ts'
import { TASMA_EN_COK_ARA_DK, TASMA_TAVANI, aktifGun, calismaSinirlari } from './tasma.ts'
import { tempoHesapla } from './tempo.ts'
import {
  TUM_HAFTA_GUNLERI,
  VARSAYILAN_AYARLAR,
  type Ayarlar,
  type Girdi,
  type Oturum,
  type OturumKategorisi,
} from './tipler.ts'

interface Vaka {
  ad: string
  gunBaslangici: string
  tasmaBaslangic: string | null
  oturumlar: [OturumKategorisi, string, string][]
  sinir: Record<string, string>
  dakikalar: Partial<Record<OturumKategorisi, Record<string, number>>>
  aktifGun: Record<string, string>
}

const dosya = JSON.parse(vakaMetni) as { araSiniriDk: number; tavan: string; vakalar: Vaka[] }

/** Vaka saatleri Istanbul duvar saatidir (yıl boyu +03:00). */
const an = (yerel: string): number => Date.parse(`${yerel}+03:00`)
const g = (gun: string): GunAnahtari => gunAnahtariYap(gun)

const ders = (bas: string, bit: string, kategori: OturumKategorisi = 'ders'): Oturum => ({
  kategori,
  uygulama: null,
  baslangicMs: an(bas),
  bitisMs: an(bit),
})

const ACIK: Ayarlar = { ...VARSAYILAN_AYARLAR, geceTasmasiBaslangic: g('2026-12-01') }

describe('gece taşması ortak vakaları (Android ve Heatmap ile aynı dosya)', () => {
  it('sabitler vaka dosyasıyla aynı', () => {
    expect(TASMA_EN_COK_ARA_DK).toBe(dosya.araSiniriDk)
    expect(TASMA_TAVANI).toBe(dosya.tavan)
    expect(dosya.vakalar.length).toBeGreaterThanOrEqual(15)
  })

  for (const vaka of dosya.vakalar) {
    it(`vaka: ${vaka.ad}`, () => {
      const ayarlar: Ayarlar = {
        ...VARSAYILAN_AYARLAR,
        gunBaslangici: vaka.gunBaslangici,
        geceTasmasiBaslangic: vaka.tasmaBaslangic === null ? null : g(vaka.tasmaBaslangic),
      }
      const oturumlar = vaka.oturumlar.map(([k, bas, bit]) => ders(bas, bit, k))

      const sinirlar = calismaSinirlari(oturumlar, ayarlar)
      for (const [gun, beklenen] of Object.entries(vaka.sinir)) {
        expect({ gun, ms: sinirlar.sinirMs(g(gun)) }).toEqual({ gun, ms: an(beklenen) })
      }

      const dilimler = oturumlariGunlereDilimle(oturumlar, ayarlar)
      for (const [kategori, gunler] of Object.entries(vaka.dakikalar)) {
        for (const [gun, dakika] of Object.entries(gunler)) {
          const parcalar = (dilimler.get(g(gun)) ?? []).filter((d) => d.kategori === kategori)
          const hesaplanan = birlesikSureMs(parcalar) / DAKIKA_MS
          expect({ kategori, gun, dakika: hesaplanan }).toEqual({ kategori, gun, dakika })
        }
      }

      for (const [simdi, gun] of Object.entries(vaka.aktifGun)) {
        const gosterilen = aktifGun(new Date(an(simdi)), ayarlar, oturumlar)
        expect({ simdi, gun: gosterilen }).toEqual({ simdi, gun })
      }
    })
  }
})

describe('gece taşması: özet, zincir ve ELO', () => {
  const girdi = (oturumlar: Oturum[], ayarlar: Ayarlar = ACIK): Girdi => ({
    ayarlar,
    hedefler: [
      {
        id: 'ders',
        baslik: 'Ders',
        metrik: 'ders_dk',
        periyot: 'gunluk',
        yon: 'en_az',
        sira: 1,
        arkaplandaGoster: true,
        bitisTarihi: null,
      },
    ],
    surumler: [
      {
        hedefId: 'ders',
        gecerliBaslangic: g('2026-12-21'),
        tamEsik: 120,
        bronzEsik: 30,
        aktifGunler: [...TUM_HAFTA_GUNLERI],
      },
    ],
    isaretler: [],
    metrikler: [],
    oturumlar,
  })
  // 21'i tam; 22'sinin gecesinde 03:50'de başlayan ders sürüyor.
  const oturumlar = [
    ders('2026-12-21T10:00:00', '2026-12-21T12:00:00'),
    ders('2026-12-23T03:50:00', '2026-12-23T04:10:00'),
  ]
  const simdi = new Date(an('2026-12-23T04:12:00'))

  it('blok sürerken dün "devam eden gün"dür: zincir kırılmaz, ELO düşmez', () => {
    const acik = durumOzeti(girdi(oturumlar), simdi)
    expect(acik.bugun).toBe('2026-12-22')
    expect(acik.gunlukKartlar[0]?.deger).toBe(20)
    expect(acik.zincir.uzunluk).toBe(1)
    const elo = hayatEloHesapla(girdi(oturumlar), acik.bugun).zamanSerisi.at(-1)
    expect(elo).toMatchObject({ tarih: '2026-12-22', degisim: 0, devamEdenBugun: true })

    // Kural kapalıyken eski davranış: 04:00'te 22'si boş kapanır ve zincir kırılır.
    const kapali = durumOzeti(girdi(oturumlar, VARSAYILAN_AYARLAR), simdi)
    expect(kapali.bugun).toBe('2026-12-23')
    expect(kapali.zincir.uzunluk).toBe(0)
  })

  it('manuel tik gösterilen güne (dün) yazıldığında o günün değeri olur', () => {
    const g1 = girdi(oturumlar)
    const ozet = durumOzeti(
      { ...g1, isaretler: [{ hedefId: 'ders', tarih: g('2026-12-22'), deger: 150, not: '' }] },
      simdi,
    )
    expect(ozet.gunHalkasi).toBe('tam')
  })

  it('tempo: gösterilen gün dün ise günün tamamı geçmiş sayılır', () => {
    const kart = {
      periyot: 'gunluk',
      yon: 'en_az',
      deger: 20,
      tamEsik: 120,
      sonuc: 'yok',
    } as const
    expect(tempoHesapla(kart, simdi, ACIK).beklenenOran).toBe(0)
    expect(tempoHesapla(kart, simdi, ACIK, g('2026-12-22')).beklenenOran).toBe(1)
    // Haftalıkta gösterilen günün hafta günü esas alınır (22 Aralık salı: 2 gün geçti).
    const haftalik = { ...kart, periyot: 'haftalik' } as const
    expect(tempoHesapla(haftalik, simdi, ACIK, g('2026-12-22')).beklenenOran).toBeCloseTo(2 / 7, 9)
  })

  it('rastgele gecelerde hiçbir dakika kaybolmaz ya da iki kez sayılmaz', () => {
    let tohum = 7
    const rastgele = (): number => {
      tohum = (tohum * 1103515245 + 12345) % 2147483648
      return tohum / 2147483648
    }
    for (let i = 0; i < 300; i += 1) {
      const liste: Oturum[] = []
      let imlec = an('2026-12-22T21:00:00')
      while (imlec < an('2026-12-23T09:00:00')) {
        const bas = imlec + Math.ceil(rastgele() * 80) * DAKIKA_MS
        const bit = bas + Math.ceil(rastgele() * 90) * DAKIKA_MS
        liste.push({ kategori: 'ders', uygulama: null, baslangicMs: bas, bitisMs: bit })
        imlec = bit
      }
      let toplam = 0
      for (const parcalar of oturumlariGunlereDilimle(liste, ACIK).values()) {
        toplam += birlesikSureMs(parcalar)
      }
      expect(toplam).toBe(birlesikSureMs(liste))
      const sinir = calismaSinirlari(liste, ACIK).sinirMs(g('2026-12-23'))
      expect(sinir).toBeGreaterThanOrEqual(an('2026-12-23T04:00:00'))
      expect(sinir).toBeLessThanOrEqual(an('2026-12-23T07:00:00'))
    }
  })
})
