import { describe, expect, it } from 'vitest'

import { gunAnahtariYap } from './gun.ts'
import { haftalikPlanHesapla } from './haftalikPlan.ts'
import { TUM_HAFTA_GUNLERI, VARSAYILAN_AYARLAR, type Girdi } from './tipler.ts'

const g = (tarih: string) => gunAnahtariYap(tarih)

function bazGirdi(): Girdi {
  return {
    ayarlar: { ...VARSAYILAN_AYARLAR },
    hedefler: [
      {
        id: 'spor',
        baslik: 'Haftada 4 antrenman',
        metrik: 'antrenman_sayisi',
        periyot: 'haftalik',
        yon: 'en_az',
        sira: 1,
        arkaplandaGoster: true,
        bitisTarihi: null,
      },
      {
        id: 'haftalik_ders',
        baslik: 'Haftada 420 dk ders',
        metrik: 'ders_dk',
        periyot: 'haftalik',
        yon: 'en_az',
        sira: 2,
        arkaplandaGoster: false,
        bitisTarihi: null,
      },
      {
        id: 'haftalik_sosyal',
        baslik: 'Haftada en çok 210 dk sosyal',
        metrik: 'sosyal_dk',
        periyot: 'haftalik',
        yon: 'en_cok',
        sira: 3,
        arkaplandaGoster: true,
        bitisTarihi: null,
      },
    ],
    surumler: [
      {
        hedefId: 'spor',
        gecerliBaslangic: g('2026-12-01'),
        tamEsik: 4,
        bronzEsik: 3,
        aktifGunler: [...TUM_HAFTA_GUNLERI],
      },
      {
        hedefId: 'haftalik_ders',
        gecerliBaslangic: g('2026-12-01'),
        tamEsik: 420,
        bronzEsik: 280,
        aktifGunler: [...TUM_HAFTA_GUNLERI],
      },
      {
        hedefId: 'haftalik_sosyal',
        gecerliBaslangic: g('2026-12-01'),
        tamEsik: 210,
        bronzEsik: 280,
        aktifGunler: [...TUM_HAFTA_GUNLERI],
      },
    ],
    isaretler: [],
    metrikler: [],
  }
}

describe('haftalikPlanHesapla', () => {
  it('pazartesi sabahı kalan 7 gün için kota ve güvenli bütçe dağılımını hesaplar', () => {
    const plan = haftalikPlanHesapla(bazGirdi(), g('2026-12-14'))
    expect(plan.haftaBaslangici).toBe('2026-12-14')
    expect(plan.haftaSonu).toBe('2026-12-20')
    expect(plan.kalanGunSayisi).toBe(7)
    expect(plan.kritikHedefSayisi).toBe(0)

    const spor = plan.hedefler.find((h) => h.hedefId === 'spor')
    expect(spor).toMatchObject({
      mevcutDeger: 0,
      kalanTamMiktar: 4,
      bugunOnerilenKota: 1,
      bronzOnerilenKota: 1,
      kritikGun: false,
      durum: 'yolunda',
    })

    const ders = plan.hedefler.find((h) => h.hedefId === 'haftalik_ders')
    expect(ders).toMatchObject({
      bugunOnerilenKota: 60,
      bronzOnerilenKota: 40,
      kritikGun: false,
    })

    const sosyal = plan.hedefler.find((h) => h.hedefId === 'haftalik_sosyal')
    expect(sosyal).toMatchObject({
      kalanGuvenliButce: 210,
      gunlukTavanButce: 30,
      bugunOnerilenKota: 30,
      kritikGun: false,
      durum: 'yolunda',
    })
  })

  it('perşembe günü 0 antrenmanda kritikGun uyarısı verir, antrenman yapılınca kritikliği kaldırır', () => {
    // 2026-12-17 Perşembe: bugün dahil 4 gün kaldı, 4 antrenman gerekiyor -> kritik!
    const sabahi = haftalikPlanHesapla(bazGirdi(), g('2026-12-17'))
    const sporSabah = sabahi.hedefler.find((h) => h.hedefId === 'spor')
    expect(sabahi.kalanGunSayisi).toBe(4)
    expect(sporSabah?.kritikGun).toBe(true)
    expect(sporSabah?.durum).toBe('kritik')
    expect(sabahi.seriIvmesi).toBe('riskte')

    // Perşembe günü 1 antrenman yapıldığında kalan 3 günde 3 antrenman -> bugünkü kota tamamlanır
    const yapildi: Girdi = {
      ...bazGirdi(),
      metrikler: [{ tarih: g('2026-12-17'), metrik: 'antrenman_sayisi', kaynak: 'hevy', deger: 1 }],
    }
    const aksami = haftalikPlanHesapla(yapildi, g('2026-12-17'))
    const sporAksam = aksami.hedefler.find((h) => h.hedefId === 'spor')
    expect(sporAksam).toMatchObject({
      mevcutDeger: 1,
      bugunkuKatki: 1,
      bugunOnerilenKota: 1,
      bugunKalanKota: 0,
      kritikGun: false,
    })
  })

  it('en_cok hedefte bütçe sıkıştığında kritik, limit aşıldığında limit_asildi döner', () => {
    const darButce: Girdi = {
      ...bazGirdi(),
      isaretler: [{ hedefId: 'haftalik_sosyal', tarih: g('2026-12-14'), deger: 180, not: '' }],
    }
    // Çarşamba (5 gün kaldı), 210 bütçenin 180'i harcandı -> kalan 30 (<= %20), günlük tavan 6 dk
    const plan = haftalikPlanHesapla(darButce, g('2026-12-16'))
    const sosyal = plan.hedefler.find((h) => h.hedefId === 'haftalik_sosyal')
    expect(sosyal).toMatchObject({
      kalanGuvenliButce: 30,
      gunlukTavanButce: 6,
      kritikGun: true,
      durum: 'kritik',
    })

    const asildi: Girdi = {
      ...bazGirdi(),
      isaretler: [{ hedefId: 'haftalik_sosyal', tarih: g('2026-12-14'), deger: 240, not: '' }],
    }
    const planAsildi = haftalikPlanHesapla(asildi, g('2026-12-16'))
    const sosyalAsildi = planAsildi.hedefler.find((h) => h.hedefId === 'haftalik_sosyal')
    expect(sosyalAsildi).toMatchObject({
      kalanGuvenliButce: 0,
      gunlukTavanButce: 0,
      bronzOnerilenKota: 8,
      durum: 'limit_asildi',
    })
  })

  it('tamamlanan en_az hedefte önerilen kotayı sıfırlar ve seri ivmesini yukseliste yapar', () => {
    const tamam: Girdi = {
      ...bazGirdi(),
      hedefler: bazGirdi().hedefler.filter((h) => h.id === 'spor'),
      metrikler: ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'].map((t) => ({
        tarih: g(t),
        metrik: 'antrenman_sayisi',
        kaynak: 'hevy',
        deger: 1,
      })),
    }
    const plan = haftalikPlanHesapla(tamam, g('2026-12-18'))
    expect(plan.seriIvmesi).toBe('yukseliste')
    expect(plan.hedefler[0]).toMatchObject({
      mevcutDeger: 4,
      bugunOnerilenKota: 0,
      bugunKalanKota: 0,
      kritikGun: false,
      durum: 'tamamlandi',
    })
  })
})
