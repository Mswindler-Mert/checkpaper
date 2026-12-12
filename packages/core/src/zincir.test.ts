import { describe, expect, it } from 'vitest'

import { gunAnahtariYap, gunEkle } from './gun.ts'
import { gunHalkasi, type HamHalka } from './halka.ts'
import { kilometreTasi } from './kilometre.ts'
import { TUM_HAFTA_GUNLERI, VARSAYILAN_AYARLAR, type Girdi } from './tipler.ts'
import { zincirHesapla } from './zincir.ts'

const g = (tarih: string) => gunAnahtariYap(tarih)

const HARF_HALKA: Record<string, HamHalka> = {
  T: 'tam',
  B: 'bronz',
  _: 'yok',
  N: 'notr',
}

/**
 * Tablo güdümlü test yardımcısı: `"TTTTTTT_T"` dizgesini ardışık günlere çevirir.
 * `sonGunBugun = true` ise dizgenin son karakteri devam eden `bugun` kabul edilir;
 * `false` ise `bugun` dizgeden bir sonraki gündür (tüm karakterler kapanmış geçmiş gündür).
 */
function dizidenZincir(dizi: string, sonGunBugun: boolean = false, baslangicHak: number = 0) {
  const baslangic = g('2026-01-01')
  const halkalar: Array<readonly [ReturnType<typeof g>, HamHalka]> = []
  for (let i = 0; i < dizi.length; i += 1) {
    const harf = dizi[i] ?? '_'
    const halka = HARF_HALKA[harf]
    if (!halka) throw new Error(`Bilinmeyen test harfi: ${harf}`)
    halkalar.push([gunEkle(baslangic, i), halka])
  }
  const bugun = sonGunBugun
    ? gunEkle(baslangic, Math.max(0, dizi.length - 1))
    : gunEkle(baslangic, dizi.length)
  return zincirHesapla(halkalar, bugun, baslangicHak)
}

describe('gunHalkasi', () => {
  const girdi: Girdi = {
    ayarlar: VARSAYILAN_AYARLAR,
    hedefler: [
      {
        id: 'adim',
        baslik: 'Adım',
        metrik: 'adim',
        periyot: 'gunluk',
        yon: 'en_az',
        sira: 10,
        arkaplandaGoster: true,
        bitisTarihi: g('2026-12-10'),
      },
      {
        id: 'ders',
        baslik: 'Ders',
        metrik: 'ders_dk',
        periyot: 'gunluk',
        yon: 'en_az',
        sira: 20,
        arkaplandaGoster: true,
        bitisTarihi: null,
      },
    ],
    surumler: [
      {
        hedefId: 'adim',
        gecerliBaslangic: g('2026-12-07'),
        tamEsik: 10000,
        bronzEsik: 5000,
        aktifGunler: TUM_HAFTA_GUNLERI,
      },
      {
        hedefId: 'ders',
        gecerliBaslangic: g('2026-12-07'),
        tamEsik: 120,
        bronzEsik: 30,
        // Yalnızca hafta içi (1..5)
        aktifGunler: [1, 2, 3, 4, 5],
      },
    ],
    isaretler: [
      // Pazartesi (07): ikisi de tam -> tam
      { hedefId: 'adim', tarih: g('2026-12-07'), deger: 10000, not: '' },
      { hedefId: 'ders', tarih: g('2026-12-07'), deger: 150, not: '' },
      // Salı (08): biri tam, biri bronz -> bronz
      { hedefId: 'adim', tarih: g('2026-12-08'), deger: 12000, not: '' },
      { hedefId: 'ders', tarih: g('2026-12-08'), deger: 45, not: '' },
      // Çarşamba (09): adım tam ama ders yok -> yok
      { hedefId: 'adim', tarih: g('2026-12-09'), deger: 10000, not: '' },
    ],
    metrikler: [],
  }

  it('surum oncesi, aktifGunler disi ve bitisTarihi sonrasi notr; karisik tam/bronz ve eksik veriyi cozer', () => {
    expect(gunHalkasi(g('2026-12-06'), girdi)).toBe('notr') // henüz sürüm başlamadı
    expect(gunHalkasi(g('2026-12-07'), girdi)).toBe('tam')
    expect(gunHalkasi(g('2026-12-08'), girdi)).toBe('bronz')
    expect(gunHalkasi(g('2026-12-09'), girdi)).toBe('yok')
    // 2026-12-12 Cumartesi: adım bitisTarihi (10 Aralık) geçti, ders hafta sonu pasif -> nötr
    expect(gunHalkasi(g('2026-12-12'), girdi)).toBe('notr')
  })
})

describe('zincirHesapla ve otomatik gumus kalkan', () => {
  it.each([
    // [dizi, sonGunBugun, beklenenUzunluk, beklenenHak, beklenenBlok, beklenenKalkanSayisi]
    ['TTTTTTT', false, 7, 1, 0, 0],
    ['TTTTTTTTTTTTTT', false, 14, 2, 0, 0],
    ['TTTTTTTTTTTTTTTTTTTTT', false, 21, 2, 0, 0], // 21 tam -> hak 2 sınırında kalır
    ['TTTTTTBT', false, 8, 0, 1, 0], // bronz 7'lik tam bloğunu sıfırlar
    ['TTTTTTT_TTTTTT', false, 14, 0, 6, 1], // kalkan günü de 7'lik bloğu sıfırlar
    ['TTTTTT_T', false, 1, 0, 1, 0], // hak 0 iken boş gün kırar
    ['TTTTTTTTTTTTTT__T', false, 17, 0, 1, 2], // hak 2 iken ardışık iki boş gün otomatik kapanır
    ['TTTTTTT__T', false, 1, 0, 1, 1], // hak 1 iken ilk boş gün kapanır, ikinci boş gün kırar
    ['TTTTTTNT', false, 7, 1, 0, 0], // nötr gün 7'lik bloğu bozmaz (K7)
    ['TTTTTTTN_T', false, 9, 0, 1, 1], // nötr gün önceki halkalı bağını koparmaz (K7)
    ['TTTTTTT_', true, 7, 1, 0, 0], // bugün boşsa zinciri kırmaz ve kalkan harcamaz (K9)
    ['TTTTTTT', true, 7, 1, 0, 0], // bugün tamsa uzunluğa dahil olur (K9)
  ])(
    '%s (bugunSon=%s) -> uzunluk=%i, hak=%i, blok=%i, kalkan=%i',
    (dizi, sonGunBugun, uzunluk, hak, blok, kalkanSayisi) => {
      const sonuc = dizidenZincir(dizi, sonGunBugun)
      expect(sonuc.uzunluk).toBe(uzunluk)
      expect(sonuc.hak).toBe(hak)
      expect(sonuc.blok).toBe(blok)
      expect(sonuc.kalkanGunleri).toHaveLength(kalkanSayisi)
    },
  )

  it('bugunDahil bayragini bugunun durumuna gore ayarlar', () => {
    expect(dizidenZincir('TTT_', true).bugunDahil).toBe(false)
    expect(dizidenZincir('TTTT', true).bugunDahil).toBe(true)
    expect(dizidenZincir('TTTB', true).bugunDahil).toBe(true)
    expect(dizidenZincir('TTTN', true).bugunDahil).toBe(false)
  })

  it('zincir baslamamisken veya kirildiktan sonraki bos gunlerde eldeki kalkan hakkini harcamaz ve korur (K8)', () => {
    const sonuc = dizidenZincir('__TT', false, 1)
    expect(sonuc.uzunluk).toBe(2)
    expect(sonuc.hak).toBe(1)
    expect(sonuc.kalkanGunleri).toHaveLength(0)
  })
})

describe('kilometreTasi', () => {
  it.each([
    [0, 'Başlangıç', 7],
    [6, 'Başlangıç', 7],
    [7, 'Haftalık Zincir', 14],
    [13, 'Haftalık Zincir', 14],
    [14, 'Gümüş Zincir', 30],
    [29, 'Gümüş Zincir', 30],
    [30, 'Altın Zincir', 60],
    [59, 'Altın Zincir', 60],
    [60, 'Efsane Zincir', 100],
    [99, 'Efsane Zincir', 100],
    [100, 'Efsane Zincir', 365],
    [364, 'Efsane Zincir', 365],
    [365, 'Efsane Zincir', 730],
    [366, 'Efsane Zincir', 730],
    [730, 'Efsane Zincir', 1095],
  ])('uzunluk %i -> %s (sonraki: %i)', (uzunluk, unvan, sonraki) => {
    expect(kilometreTasi(uzunluk)).toEqual({ unvan, sonraki })
  })
})
