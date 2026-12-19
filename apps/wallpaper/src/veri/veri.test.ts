import { durumOzeti } from '@checkpaper/core'
import { describe, expect, it } from 'vitest'

import { apiVerisiniGirdiyeCevir } from './donustur.ts'
import { sonrakiBeklemeMs, YOKLAMA_ARALIGI_MS } from './geriCekilme.ts'
import { arkaplanVerisiGetir, isaretGonder, uctanAdresiOlustur } from './istemci.ts'
import { anahtardanOnek, onbellekOku, onbellekSil, onbellekYaz } from './onbellek.ts'

const ANAHTAR = `ck_0123abcd_${'b'.repeat(64)}`

const ornekVeri = {
  ayarlar: {
    gun_baslangici: '04:00',
    uyanik_baslangic: '08:00',
    uyanik_bitis: '24:00',
    gece_baslangici: '23:00',
    saat_dilimi: 'Europe/Istanbul',
  },
  goals: [
    {
      id: 'g1',
      baslik: 'Adım',
      metrik: 'adim',
      periyot: 'gunluk',
      yon: 'en_az',
      sira: 10,
      arkaplanda_goster: true,
      bitis_tarihi: null,
    },
  ],
  goal_versions: [
    {
      id: 'v1',
      goal_id: 'g1',
      gecerli_baslangic: '2026-12-01',
      tam_esik: 10000,
      bronz_esik: 5000,
      aktif_gunler: [1, 2, 3, 4, 5, 6, 7],
    },
  ],
  manual_marks: [{ id: 'm1', goal_id: 'g1', tarih: '2026-12-12', deger: 7340, not: '' }],
  daily_metrics: [],
}

describe('apiVerisiniGirdiyeCevir', () => {
  it('snake_case yaniti core girdisine cevirir', () => {
    const girdi = apiVerisiniGirdiyeCevir(ornekVeri)
    expect(girdi.ayarlar.uyanikBitis).toBe('24:00')
    expect(girdi.hedefler[0]).toMatchObject({ id: 'g1', arkaplandaGoster: true, bitisTarihi: null })
    expect(girdi.surumler[0]).toMatchObject({ hedefId: 'g1', tamEsik: 10000, bronzEsik: 5000 })
    expect(girdi.isaretler[0]?.deger).toBe(7340)
  })

  it('ayarlar satiri yoksa (null) varsayilan ayarlari kullanir', () => {
    expect(apiVerisiniGirdiyeCevir({ ...ornekVeri, ayarlar: null }).ayarlar.gunBaslangici).toBe(
      '04:00',
    )
  })

  it('M2 sessions dizisini donusturur; eski M1 onbelleginde sessions yoksa bos dizi kabul eder', () => {
    // M1 önbellek uyumu
    expect(apiVerisiniGirdiyeCevir(ornekVeri).oturumlar).toEqual([])

    const m2Veri = {
      ...ornekVeri,
      goals: [
        {
          id: 'g_satranc',
          baslik: 'Satranç',
          metrik: 'satranc_dk',
          periyot: 'gunluk',
          yon: 'en_az',
          sira: 10,
          arkaplanda_goster: true,
          bitis_tarihi: null,
        },
      ],
      goal_versions: [
        {
          id: 'v_satranc',
          goal_id: 'g_satranc',
          gecerli_baslangic: '2026-12-01',
          tam_esik: 30,
          bronz_esik: 10,
          aktif_gunler: [1, 2, 3, 4, 5, 6, 7],
        },
      ],
      manual_marks: [],
      sessions: [
        {
          kategori: 'satranc',
          uygulama: 'chess-coach',
          baslangic: '2026-12-13T18:00:00Z',
          bitis: '2026-12-13T18:35:00Z',
        },
      ],
    }

    const girdi = apiVerisiniGirdiyeCevir(m2Veri)
    expect(girdi.oturumlar).toHaveLength(1)
    const ozet = durumOzeti(girdi, new Date('2026-12-13T19:00:00Z'))
    expect(ozet.gunlukKartlar[0]).toMatchObject({ deger: 35, sonuc: 'tam' })
  })

  it('bozuk bicimde hata firlatir (cagiran onbellege duser)', () => {
    expect(() => apiVerisiniGirdiyeCevir(null)).toThrow(TypeError)
    expect(() => apiVerisiniGirdiyeCevir({ ...ornekVeri, goals: 'x' })).toThrow(TypeError)
    expect(() => apiVerisiniGirdiyeCevir({ ...ornekVeri, sessions: 'x' })).toThrow(TypeError)
    expect(() =>
      apiVerisiniGirdiyeCevir({
        ...ornekVeri,
        sessions: [
          {
            kategori: 'gecersiz',
            uygulama: null,
            baslangic: '2026-12-13T18:00:00Z',
            bitis: '2026-12-13T18:10:00Z',
          },
        ],
      }),
    ).toThrow(TypeError)
    expect(() =>
      apiVerisiniGirdiyeCevir({
        ...ornekVeri,
        sessions: [
          {
            kategori: 'ders',
            uygulama: null,
            baslangic: '2026-12-13T18:20:00Z',
            bitis: '2026-12-13T18:10:00Z',
          },
        ],
      }),
    ).toThrow(RangeError)
    expect(() =>
      apiVerisiniGirdiyeCevir({
        ...ornekVeri,
        manual_marks: [{ goal_id: 'g1', tarih: '2026-02-30', deger: 1 }],
      }),
    ).toThrow(RangeError)
  })
})

describe('geri cekilme', () => {
  it('basarida 5 dk, ardisik hatalarda 1-2-5-15-30 dk ve sonra 30 dk dondurur', () => {
    expect(sonrakiBeklemeMs(0)).toBe(YOKLAMA_ARALIGI_MS)
    expect([1, 2, 3, 4, 5, 6, 20].map((n) => sonrakiBeklemeMs(n) / 60_000)).toEqual([
      1, 2, 5, 15, 30, 30, 30,
    ])
  })
})

describe('uctanAdresiOlustur', () => {
  it('https adresini normallestirir; http yalnizca localhost icin, gecersizleri reddeder', () => {
    expect(uctanAdresiOlustur('https://abc.supabase.co/')).toBe(
      'https://abc.supabase.co/functions/v1/arkaplan',
    )
    expect(uctanAdresiOlustur('http://localhost:54321')).toBe(
      'http://localhost:54321/functions/v1/arkaplan',
    )
    expect(uctanAdresiOlustur('http://abc.supabase.co')).toBeNull()
    expect(uctanAdresiOlustur('abc.supabase.co')).toBeNull()
    expect(uctanAdresiOlustur('  ')).toBeNull()
  })
})

describe('arkaplanVerisiGetir', () => {
  const uc = 'https://abc.supabase.co/functions/v1/arkaplan'
  const yanit =
    (govde: unknown, status = 200) =>
    () =>
      Promise.resolve(new Response(JSON.stringify(govde), { status }))

  it('anahtari yalnizca baslikta gonderir (URL temiz)', async () => {
    let gorulenUrl = ''
    let gorulenBaslik: string | null = null
    const sonuc = await arkaplanVerisiGetir(uc, ANAHTAR, (url, init) => {
      gorulenUrl = String(url)
      gorulenBaslik = new Headers(init?.headers).get('x-checkpaper-anahtar')
      return Promise.resolve(
        new Response(JSON.stringify({ surum: 1, sunucuZamani: 'z', veri: ornekVeri })),
      )
    })
    expect(sonuc.tur).toBe('tamam')
    expect(gorulenUrl).toBe(uc)
    expect(gorulenUrl).not.toContain('ck_')
    expect(gorulenBaslik).toBe(ANAHTAR)
  })

  it('401 -> yetkisiz; 5xx, ag hatasi ve bozuk govde -> hata', async () => {
    expect(await arkaplanVerisiGetir(uc, ANAHTAR, yanit({ hata: 'yetkisiz' }, 401))).toEqual({
      tur: 'yetkisiz',
    })
    expect(await arkaplanVerisiGetir(uc, ANAHTAR, yanit({}, 500))).toEqual({ tur: 'hata' })
    expect(await arkaplanVerisiGetir(uc, ANAHTAR, () => Promise.reject(new Error('ag')))).toEqual({
      tur: 'hata',
    })
    expect(await arkaplanVerisiGetir(uc, ANAHTAR, yanit({ surum: 2 }))).toEqual({ tur: 'hata' })
  })
})

describe('isaretGonder', () => {
  const uc = 'https://abc.supabase.co/functions/v1/arkaplan'
  const ornek = [{ goal_id: 'g1', tarih: '2026-12-19', deger: 30 }]

  it('POST ile anahtarı başlıkta gönderir ve 200de tamam döner', async () => {
    let gorulenUrl = ''
    let gorulenYontem = ''
    let gorulenBaslik: string | null = null
    let gorulenTip: string | null = null
    let gorulenGovde = ''

    const sonuc = await isaretGonder(uc, ANAHTAR, ornek, (url, init) => {
      gorulenUrl = String(url)
      gorulenYontem = init?.method ?? ''
      const h = new Headers(init?.headers)
      gorulenBaslik = h.get('x-checkpaper-anahtar')
      gorulenTip = h.get('content-type')
      gorulenGovde = String(init?.body ?? '')
      return Promise.resolve(new Response(JSON.stringify({ surum: 1, isaret: 1 }), { status: 200 }))
    })

    expect(sonuc).toBe('tamam')
    expect(gorulenUrl).toBe(uc)
    expect(gorulenUrl).not.toContain('ck_')
    expect(gorulenYontem).toBe('POST')
    expect(gorulenBaslik).toBe(ANAHTAR)
    expect(gorulenTip).toBe('application/json')
    expect(JSON.parse(gorulenGovde)).toEqual({ isaretler: ornek })
  })

  it('403 -> kapsam_yok, 401 -> yetkisiz, 5xx ve ağ hatası -> hata', async () => {
    const yanit = (status: number) => () => Promise.resolve(new Response('{}', { status }))
    expect(await isaretGonder(uc, ANAHTAR, ornek, yanit(403))).toBe('kapsam_yok')
    expect(await isaretGonder(uc, ANAHTAR, ornek, yanit(401))).toBe('yetkisiz')
    expect(await isaretGonder(uc, ANAHTAR, ornek, yanit(500))).toBe('hata')
    expect(await isaretGonder(uc, ANAHTAR, ornek, () => Promise.reject(new Error('ag')))).toBe(
      'hata',
    )
  })
})

describe('onbellek', () => {
  function sahteDepo() {
    const m = new Map<string, string>()
    return {
      m,
      depo: {
        getItem: (k: string) => m.get(k) ?? null,
        setItem: (k: string, v: string) => void m.set(k, v),
        removeItem: (k: string) => void m.delete(k),
      } as unknown as Storage,
    }
  }

  it('yalnizca yaniti saklar; cihaz anahtari ne adda ne degerde bulunur', () => {
    const { m, depo } = sahteDepo()
    const onek = anahtardanOnek(ANAHTAR)
    expect(onek).toBe('ck_0123abcd')

    onbellekYaz(onek, { alindi: 1, sunucuZamani: 'z', veri: ornekVeri }, depo)
    for (const [k, v] of m) {
      expect(k).not.toContain('b'.repeat(64))
      expect(v).not.toContain('b'.repeat(64))
    }
    expect(onbellekOku(onek, depo)?.alindi).toBe(1)

    onbellekSil(onek, depo)
    expect(onbellekOku(onek, depo)).toBeNull()
  })

  it('bozuk kaydi veya depo yoksa null doner', () => {
    const { m, depo } = sahteDepo()
    m.set('checkpaper:arkaplan:v1:ck_0123abcd', '{bozuk')
    expect(onbellekOku('ck_0123abcd', depo)).toBeNull()
    expect(onbellekOku('ck_0123abcd', null)).toBeNull()
  })
})
