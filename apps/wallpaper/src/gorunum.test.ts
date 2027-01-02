import type { Kart, TempoSonucu } from '@checkpaper/core'
import { describe, expect, it } from 'vitest'

import livelyMetni from '../public/LivelyProperties.json?raw'

import {
  bentoYogunMu,
  eloRozetMetni,
  haftalikKritikIpucu,
  halkaOrani,
  isaretSecenekleri,
  miktar,
  odakSec,
  selam,
} from './gorunum.ts'
import { temaCoz, TEMALAR, temaPaleti, VARSAYILAN_TEMA } from './tema.ts'

function kart(ek: Partial<Kart>): Kart {
  return {
    hedefId: 'h',
    baslik: 'Satranç',
    metrik: 'satranc_dk',
    periyot: 'gunluk',
    yon: 'en_az',
    birim: 'dk',
    sira: 0,
    arkaplandaGoster: true,
    deger: 0,
    bugunkuKatki: 0,
    tamEsik: 30,
    bronzEsik: 10,
    sonuc: 'yok',
    kesin: false,
    manuel: false,
    bugunManuel: false,
    not: '',
    ...ek,
  }
}

const tempo = (durum: TempoSonucu['durum'], beklenenOran: number | null = null): TempoSonucu => ({
  durum,
  beklenenOran,
})

describe('miktar', () => {
  it('dakikayı saat/dakika olarak yazar', () => {
    expect(miktar(45, 'dk')).toBe('45 dk')
    expect(miktar(65, 'dk')).toBe('1 sa 05 dk')
    expect(miktar(120, 'dk')).toBe('2 sa')
    expect(miktar(11.2, 'dk')).toBe('12 dk')
  })
  it('diğer birimleri binlik ayraçla yazar', () => {
    expect(miktar(7340, 'adım')).toBe('7.340 adım')
    expect(miktar(-3, 'adet')).toBe('0 adet')
  })
})

describe('halkaOrani', () => {
  it('en_az: değer / tam eşik, 0..1', () => {
    expect(halkaOrani(kart({ deger: 15 }))).toBe(0.5)
    expect(halkaOrani(kart({ deger: 50 }))).toBe(1)
    expect(halkaOrani(kart({ deger: undefined }))).toBe(0)
  })
  it('en_cok: kalan hak oranı', () => {
    expect(halkaOrani(kart({ yon: 'en_cok', tamEsik: 60, deger: 15 }))).toBe(0.75)
    expect(halkaOrani(kart({ yon: 'en_cok', tamEsik: 60, deger: 90 }))).toBe(0)
    expect(halkaOrani(kart({ yon: 'en_cok', tamEsik: 60, deger: undefined }))).toBe(1)
    expect(halkaOrani(kart({ yon: 'en_cok', tamEsik: 0, deger: 0 }))).toBe(1)
    expect(halkaOrani(kart({ yon: 'en_cok', tamEsik: 0, deger: 2 }))).toBe(0)
  })
})

describe('odakSec', () => {
  it('günlük hedef yoksa null', () => {
    expect(odakSec([])).toBeNull()
  })

  it('geride en_az hedefte açığı ve kalanı söyler', () => {
    const odak = odakSec([
      {
        kart: kart({ hedefId: 'a', baslik: 'Ders', deger: 100, tamEsik: 210, sira: 0 }),
        tempo: tempo('yolunda', 0.4),
      },
      { kart: kart({ hedefId: 'b', deger: 8, sira: 1 }), tempo: tempo('geride', 0.66) },
    ])
    expect(odak).toEqual({
      ton: 'geride',
      on: 'Satranç: ',
      vurgu: '12 dk geridesin',
      son: '. Tam halka için 22 dk kaldı.',
    })
  })

  it('yetişmez, gerideden önce gelir', () => {
    const odak = odakSec([
      { kart: kart({ hedefId: 'a', deger: 8, sira: 0 }), tempo: tempo('geride', 0.6) },
      {
        kart: kart({
          hedefId: 'b',
          baslik: 'Sosyal medya',
          yon: 'en_cok',
          tamEsik: 60,
          deger: 75,
          sira: 1,
        }),
        tempo: tempo('yetismez'),
      },
    ])
    expect(odak?.ton).toBe('yetismez')
    expect(odak?.vurgu).toBe('limit 15 dk aşıldı')
  })

  it('en_cok limite yakınken kalan hakkı söyler', () => {
    const odak = odakSec([
      {
        kart: kart({ yon: 'en_cok', baslik: 'Instagram', tamEsik: 30, deger: 26 }),
        tempo: tempo('geride'),
      },
    ])
    expect(odak?.vurgu).toBe('limite 4 dk kaldı')
  })

  it('herkes yolundaysa sıradaki en_az hedefi önerir', () => {
    const odak = odakSec([
      { kart: kart({ deger: 20 }), tempo: tempo('yolunda', 0.5) },
      {
        kart: kart({ hedefId: 'b', yon: 'en_cok', tamEsik: 60, deger: 10 }),
        tempo: tempo('yolunda'),
      },
    ])
    expect(odak).toEqual({
      ton: 'yolunda',
      on: '',
      vurgu: 'Her şey yolunda.',
      son: ' Sırada Satranç: 10 dk kaldı.',
    })
  })

  it('hepsi tamamsa kutlar', () => {
    const odak = odakSec([
      { kart: kart({ deger: 40, sonuc: 'tam', kesin: true }), tempo: tempo('yolunda', 0.5) },
    ])
    expect(odak?.ton).toBe('tamam')
  })
})

describe('selam ve tema', () => {
  it('saate göre selam', () => {
    expect(selam(3)).toBe('İyi geceler')
    expect(selam(9)).toBe('Günaydın')
    expect(selam(14)).toBe('İyi günler')
    expect(selam(21)).toBe('İyi akşamlar')
  })
  it('Lively sıra numarasını ve kimliği çözer, bilinmeyeni varsayılana düşürür', () => {
    expect(temaCoz(2)).toBe('kuzey')
    expect(temaCoz('3')).toBe('okyanus')
    expect(temaCoz('gunbatimi')).toBe('gunbatimi')
    expect(temaCoz(4)).toBe('sehir')
    expect(temaCoz(9)).toBe('sehir')
    expect(temaCoz(null)).toBe('sehir')
  })

  it('Lively menüsündeki liste ve varsayılan, kodla aynı sıradadır', () => {
    const { tema } = JSON.parse(livelyMetni) as { tema: { value: number; items: string[] } }
    expect(tema.items).toHaveLength(TEMALAR.length)
    expect(temaCoz(tema.value)).toBe(VARSAYILAN_TEMA)
    // Eski kurulumda kayıtlı 0, kullanıcının gördüğü temayı değiştirmez.
    expect(temaCoz(0)).toBe('gece')
  })

  it('her temada komşu hedefler ayrı renktedir', () => {
    for (const { kimlik } of TEMALAR) {
      const palet = temaPaleti(kimlik)
      expect(new Set(palet).size).toBe(palet.length)
    }
  })
})

describe('isaretSecenekleri', () => {
  it('antrenman_sayisi için Push/Pull/Bacak seçenekleri üretir', () => {
    expect(
      isaretSecenekleri(kart({ metrik: 'antrenman_sayisi', tamEsik: 4, birim: 'gün' })),
    ).toEqual([
      { etiket: 'Push yapıldı', deger: 1, not: 'Push' },
      { etiket: 'Pull yapıldı', deger: 1, not: 'Pull' },
      { etiket: 'Bacak yapıldı', deger: 1, not: 'Bacak' },
    ])
  })

  it('en_az dk hedefi için tam eşik miktarını biçimler', () => {
    expect(isaretSecenekleri(kart({ yon: 'en_az', tamEsik: 90, birim: 'dk' }))).toEqual([
      { etiket: 'Tamamlandı (1 sa 30 dk)', deger: 90, not: '' },
    ])
    expect(isaretSecenekleri(kart({ yon: 'en_az', tamEsik: 0, birim: 'adet' }))).toEqual([
      { etiket: 'Tamamlandı (1 adet)', deger: 1, not: '' },
    ])
  })

  it('en_cok hedefi için 0 değerli limit seçeneği üretir', () => {
    expect(
      isaretSecenekleri(kart({ yon: 'en_cok', baslik: 'Instagram', tamEsik: 30, birim: 'dk' })),
    ).toEqual([{ etiket: 'Limit içinde kaldım', deger: 0, not: '' }])
  })

  it('bugunManuel true ise sona işareti kaldır seçeneği ekler', () => {
    expect(
      isaretSecenekleri(kart({ yon: 'en_az', tamEsik: 30, birim: 'dk', bugunManuel: true })),
    ).toEqual([
      { etiket: 'Tamamlandı (30 dk)', deger: 30, not: '' },
      { etiket: 'Bugünkü işareti kaldır', deger: null, not: '' },
    ])
  })
})

describe('eloRozetMetni ve haftalikKritikIpucu', () => {
  it('ELO puanı ve 7 günlük değişimi işaretli biçimler', () => {
    expect(eloRozetMetni({ guncelElo: 1248, son7GunDegisim: 14 })).toBe('ELO 1248 (+14)')
    expect(eloRozetMetni({ guncelElo: 1200, son7GunDegisim: 0 })).toBe('ELO 1200 (0)')
    expect(eloRozetMetni({ guncelElo: 1180, son7GunDegisim: -20 })).toBe('ELO 1180 (-20)')
  })

  it('kritik haftalık hedef varsa kısa ipucu üretir, yoksa null döner', () => {
    expect(haftalikKritikIpucu({ hedefler: [] })).toBeNull()
    expect(
      haftalikKritikIpucu({
        hedefler: [
          {
            hedefId: 'spor',
            baslik: 'Haftada 4 antrenman',
            metrik: 'antrenman_sayisi',
            birim: 'adet',
            yon: 'en_az',
            arkaplandaGoster: true,
            mevcutDeger: 0,
            bugunkuKatki: 0,
            tamEsik: 4,
            bronzEsik: 3,
            sonuc: 'yok',
            kalanGunSayisi: 4,
            kalanTamMiktar: 4,
            kalanBronzMiktar: 3,
            bugunOnerilenKota: 1,
            bugunKalanKota: 1,
            bronzOnerilenKota: 1,
            kalanGuvenliButce: null,
            gunlukTavanButce: null,
            kritikGun: true,
            durum: 'kritik',
          },
        ],
      }),
    ).toBe('Haftada 4 antrenman: bugün 1 adet kritik')
  })
})

describe('bentoYogunMu', () => {
  it('7 hucreye kadar kartlar tam boyda kalir', () => {
    expect(bentoYogunMu(7, 0)).toBe(false)
    expect(bentoYogunMu(6, 2)).toBe(false)
  })

  it('8 hedefin 7 si acikken satirlar kisalir', () => {
    expect(bentoYogunMu(7, 1)).toBe(true)
    expect(bentoYogunMu(8, 0)).toBe(true)
  })
})
