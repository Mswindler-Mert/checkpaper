import { describe, expect, it } from 'vitest'

import {
  antrenmanTuruCoz,
  siradakiAntrenman,
  siradakiAntrenmanMetni,
  sonrakiAntrenmanTuru,
  ANTRENMAN_GERI_BAKIS_GUN,
} from './antrenman.ts'
import { gunAnahtariYap } from './gun.ts'
import { durumOzeti } from './ozet.ts'
import {
  TUM_HAFTA_GUNLERI,
  VARSAYILAN_AYARLAR,
  type Girdi,
  type GunlukMetrik,
  type Hedef,
  type ManuelIsaret,
} from './tipler.ts'

const g = (tarih: string) => gunAnahtariYap(tarih)

const spor: Hedef = {
  id: 'spor',
  baslik: 'Antrenman',
  metrik: 'antrenman_sayisi',
  periyot: 'haftalik',
  yon: 'en_az',
  sira: 1,
  arkaplandaGoster: true,
  bitisTarihi: null,
}

const hevy = (tarih: string, metrik: string, deger = 1): GunlukMetrik => ({
  tarih: g(tarih),
  metrik,
  kaynak: 'hevy',
  deger,
})

const isaret = (tarih: string, not: string, deger = 1): ManuelIsaret => ({
  hedefId: 'spor',
  tarih: g(tarih),
  deger,
  not,
})

function girdi(ek: Partial<Girdi> = {}): Girdi {
  return {
    ayarlar: VARSAYILAN_AYARLAR,
    hedefler: [spor],
    surumler: [],
    isaretler: [],
    metrikler: [],
    ...ek,
  }
}

describe('antrenmanTuruCoz', () => {
  it.each([
    ['Push 1', 'push'],
    ['push', 'push'],
    ['Push A (göğüs)', 'push'],
    ['İtiş günü', 'push'],
    ['Pull 2', 'pull'],
    ['PULL DAY', 'pull'],
    ['Çekiş', 'pull'],
    ['Bacak', 'bacak'],
    ['Bacak günü 3', 'bacak'],
    ['Leg Day', 'bacak'],
    ['legs', 'bacak'],
    ['Push1', 'push'],
  ])('%s -> %s', (baslik, beklenen) => {
    expect(antrenmanTuruCoz(baslik)).toBe(beklenen)
  })

  it.each(['Upper Body', 'Full body', 'Push Pull Legs', 'Legend', '', null, undefined])(
    'belirsiz başlık %j -> null',
    (baslik) => {
      expect(antrenmanTuruCoz(baslik)).toBeNull()
    },
  )
})

describe('sonrakiAntrenmanTuru', () => {
  it('Push → Pull → Bacak → Push döngüsünü izler', () => {
    expect(sonrakiAntrenmanTuru('push')).toBe('pull')
    expect(sonrakiAntrenmanTuru('pull')).toBe('bacak')
    expect(sonrakiAntrenmanTuru('bacak')).toBe('push')
  })
})

describe('siradakiAntrenman', () => {
  const bugun = g('2026-12-14')

  it('bilinen antrenman yoksa null döner', () => {
    expect(siradakiAntrenman(girdi(), bugun)).toBeNull()
    expect(
      siradakiAntrenman(girdi({ metrikler: [hevy('2026-12-13', 'antrenman_sayisi')] }), bugun),
    ).toBeNull()
  })

  it('Hevy tür metriklerindeki en son günden sıradakini türetir', () => {
    const sonuc = siradakiAntrenman(
      girdi({
        metrikler: [hevy('2026-12-10', 'antrenman_push'), hevy('2026-12-12', 'antrenman_pull')],
      }),
      bugun,
    )
    expect(sonuc).toEqual({ siradaki: 'bacak', son: { tur: 'pull', tarih: g('2026-12-12') } })
  })

  it('bacaktan sonra yeniden push gelir', () => {
    const sonuc = siradakiAntrenman(
      girdi({ metrikler: [hevy('2026-12-14', 'antrenman_bacak')] }),
      bugun,
    )
    expect(sonuc?.siradaki).toBe('push')
  })

  it('manuel işaret notundan ("Push 1 yapıldı") tür çıkarır', () => {
    const sonuc = siradakiAntrenman(
      girdi({ isaretler: [isaret('2026-12-13', 'Push 1 yapıldı')] }),
      bugun,
    )
    expect(sonuc).toEqual({ siradaki: 'pull', son: { tur: 'push', tarih: g('2026-12-13') } })
  })

  it('aynı gün manuel işaret Hevy verisini geçersiz kılar', () => {
    const sonuc = siradakiAntrenman(
      girdi({
        metrikler: [hevy('2026-12-13', 'antrenman_push')],
        isaretler: [isaret('2026-12-13', 'Bacak')],
      }),
      bugun,
    )
    expect(sonuc?.son.tur).toBe('bacak')
  })

  it('türü anlaşılamayan manuel işaret o günün Hevy türünü de yok sayar ve eski güne iner', () => {
    const sonuc = siradakiAntrenman(
      girdi({
        metrikler: [hevy('2026-12-13', 'antrenman_push'), hevy('2026-12-11', 'antrenman_pull')],
        isaretler: [isaret('2026-12-13', 'yaptim')],
      }),
      bugun,
    )
    expect(sonuc?.son).toEqual({ tur: 'pull', tarih: g('2026-12-11') })
  })

  it('0 değerli manuel işaret o günün antrenmanını siler', () => {
    const sonuc = siradakiAntrenman(
      girdi({
        metrikler: [hevy('2026-12-13', 'antrenman_push')],
        isaretler: [isaret('2026-12-13', 'Push', 0)],
      }),
      bugun,
    )
    expect(sonuc).toBeNull()
  })

  it('başka hedeflerin işaretlerini ve Hevy dışı kaynakları dikkate almaz', () => {
    const baska: ManuelIsaret = { hedefId: 'baska', tarih: g('2026-12-13'), deger: 1, not: 'Push' }
    const sonuc = siradakiAntrenman(
      girdi({
        isaretler: [baska],
        metrikler: [{ ...hevy('2026-12-13', 'antrenman_push'), kaynak: 'manuel_giris' }],
      }),
      bugun,
    )
    expect(sonuc).toBeNull()
  })

  it('aynı günde birden çok tür varsa en çok yapılanı, eşitlikte döngüde en ilerideki seçilir', () => {
    const cokluTur = siradakiAntrenman(
      girdi({
        metrikler: [
          hevy('2026-12-13', 'antrenman_push', 2),
          hevy('2026-12-13', 'antrenman_pull', 1),
        ],
      }),
      bugun,
    )
    expect(cokluTur?.son.tur).toBe('push')

    const esit = siradakiAntrenman(
      girdi({
        metrikler: [hevy('2026-12-13', 'antrenman_push'), hevy('2026-12-13', 'antrenman_pull')],
      }),
      bugun,
    )
    expect(esit?.son.tur).toBe('pull')
  })

  it('geri bakış penceresinin dışındaki ve gelecekteki kayıtları yok sayar', () => {
    const cokEski = siradakiAntrenman(
      girdi({ metrikler: [hevy('2026-10-01', 'antrenman_push')] }),
      bugun,
    )
    expect(cokEski).toBeNull()

    const gelecek = siradakiAntrenman(
      girdi({ metrikler: [hevy('2026-12-20', 'antrenman_push')] }),
      bugun,
    )
    expect(gelecek).toBeNull()

    // Pencerenin en eski günü (bugün dahil ANTRENMAN_GERI_BAKIS_GUN gün) içeridedir.
    const sinir = siradakiAntrenman(
      girdi({ metrikler: [hevy('2026-11-03', 'antrenman_push')] }),
      bugun,
    )
    expect(ANTRENMAN_GERI_BAKIS_GUN).toBe(42)
    expect(sinir?.son.tarih).toBe(g('2026-11-03'))
    expect(
      siradakiAntrenman(girdi({ metrikler: [hevy('2026-11-02', 'antrenman_push')] }), bugun),
    ).toBeNull()
  })

  it('durumOzeti çıktısında siradakiAntrenman alanı bulunur', () => {
    const ozet = durumOzeti(
      girdi({
        surumler: [
          {
            hedefId: 'spor',
            gecerliBaslangic: g('2026-12-01'),
            tamEsik: 4,
            bronzEsik: 3,
            aktifGunler: TUM_HAFTA_GUNLERI,
          },
        ],
        metrikler: [
          hevy('2026-12-14', 'antrenman_sayisi'),
          hevy('2026-12-14', 'antrenman_push'),
          hevy('2026-12-15', 'antrenman_sayisi'),
          hevy('2026-12-15', 'antrenman_pull'),
        ],
      }),
      new Date('2026-12-16T09:00:00Z'),
    )
    expect(ozet.siradakiAntrenman).toEqual({
      siradaki: 'bacak',
      son: { tur: 'pull', tarih: g('2026-12-15') },
    })
    expect(ozet.haftalikKartlar[0]?.deger).toBe(2)
  })
})

describe('siradakiAntrenmanMetni', () => {
  const sira = (
    tur: 'push' | 'pull' | 'bacak',
    siradaki: 'push' | 'pull' | 'bacak',
    tarih: string,
  ) => ({
    siradaki,
    son: { tur, tarih: g(tarih) },
  })

  it('bilinen antrenman yoksa null doner', () => {
    expect(siradakiAntrenmanMetni(null, g('2026-12-15'))).toBeNull()
  })

  it('siradaki ve son antrenmani Turkce etiketle verir', () => {
    expect(siradakiAntrenmanMetni(sira('push', 'pull', '2026-12-14'), g('2026-12-15'))).toEqual({
      siradaki: 'Pull',
      ayrinti: 'Son: Push · dün',
    })
    expect(siradakiAntrenmanMetni(sira('pull', 'bacak', '2026-12-15'), g('2026-12-15'))).toEqual({
      siradaki: 'Bacak',
      ayrinti: 'Son: Pull · bugün',
    })
    expect(siradakiAntrenmanMetni(sira('bacak', 'push', '2026-12-10'), g('2026-12-15'))).toEqual({
      siradaki: 'Push',
      ayrinti: 'Son: Bacak · 5 gün önce',
    })
  })
})
