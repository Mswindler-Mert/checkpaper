import { durumOzeti, gunAnahtariYap, type Ayarlar } from '@checkpaper/core'
import { describe, expect, it } from 'vitest'

import { apiVerisiniGirdiyeCevir, gorevleriCevir } from './donustur.ts'
import { sonrakiBeklemeMs, YOKLAMA_ARALIGI_MS } from './geriCekilme.ts'
import {
  arkaplanVerisiGetir,
  GETIR_ZAMAN_ASIMI_MS,
  ISARET_ZAMAN_ASIMI_MS,
  isaretGonder,
  uctanAdresiOlustur,
} from './istemci.ts'
import {
  isaretHataMesaji,
  iyimserIsaretleriUygula,
  onaylanmisIslemleriTemizle,
  tekrarDenenebilirMi,
  type IyimserIslem,
} from './iyimserIsaret.ts'
import { anahtardanOnek, onbellekOku, onbellekSil, onbellekYaz } from './onbellek.ts'
import { ozetAl, gorevOzetiAl } from './ozetOnbellek.ts'
import { sonrakiDakikaBeklemeMs, sonrakiYoklamaBeklemeMs } from './zamanlayici.ts'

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
    {
      id: 'g2',
      baslik: 'Okuma',
      metrik: 'okuma_dk',
      periyot: 'gunluk',
      yon: 'en_az',
      sira: 20,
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
    {
      id: 'v2',
      goal_id: 'g2',
      gecerli_baslangic: '2026-12-01',
      tam_esik: 30,
      bronz_esik: 15,
      aktif_gunler: [1, 2, 3, 4, 5, 6, 7],
    },
  ],
  manual_marks: [{ id: 'm1', goal_id: 'g1', tarih: '2026-12-12', deger: 7340, not: '' }],
  daily_metrics: [],
}

async function cevrimdisiIken<T>(calistir: () => Promise<T>): Promise<T> {
  const sahipMi = Object.prototype.hasOwnProperty.call(navigator, 'onLine')
  const eskiTanim = Object.getOwnPropertyDescriptor(navigator, 'onLine')
  Object.defineProperty(navigator, 'onLine', {
    value: false,
    configurable: true,
  })
  try {
    return await calistir()
  } finally {
    if (sahipMi && eskiTanim) {
      Object.defineProperty(navigator, 'onLine', eskiTanim)
    } else {
      Reflect.deleteProperty(navigator, 'onLine')
    }
  }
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

  it('dersleri donusturur; eski sunucu yanitinda ders alanlari yoksa bos liste ve varsayilan sure kalir', () => {
    const eski = apiVerisiniGirdiyeCevir(ornekVeri)
    expect([eski.dersler, eski.dersKapasiteDk]).toEqual([[], 360])

    const konu = { id: 'k', kod: 'k01', ad: 'Simpson', sira: 1, tahmini_dk: null, zayif: false }
    const ders = { id: 'd', kod: 'numeric', ad: 'Numeric', tur: 'sinav', kapsam_belli: true }
    const veri = (durum: string, tarih: string | null) => ({
      ...ornekVeri,
      ders_kapasite_dk: 420,
      dersler: [{ ...ders, tarih, konular: [{ ...konu, durum }] }],
    })
    const yeni = apiVerisiniGirdiyeCevir(veri('anlatildi', '2027-01-04T10:00:00+00:00'))
    expect(yeni.dersKapasiteDk).toBe(420)
    expect(yeni.dersler).toMatchObject([
      {
        kod: 'numeric',
        tarihMs: Date.parse('2027-01-04T13:00:00+03:00'),
        konular: [{ kod: 'k01', tahminiDk: null, durum: 'anlatildi' }],
      },
    ])
    expect(apiVerisiniGirdiyeCevir(veri('bitti', null)).dersler![0]!.tarihMs).toBeNull()
    expect(() => apiVerisiniGirdiyeCevir(veri('belki', null))).toThrow(TypeError)
    expect(() => apiVerisiniGirdiyeCevir(veri('bitti', 'dün'))).toThrow(RangeError)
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
    expect(uctanAdresiOlustur('http://[::1]:54321')).toBe(
      'http://[::1]:54321/functions/v1/arkaplan',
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

  it('varsayilan zaman asimi sabitlerini disari acar', () => {
    expect(GETIR_ZAMAN_ASIMI_MS).toBe(12_000)
    expect(ISARET_ZAMAN_ASIMI_MS).toBe(10_000)
  })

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

  it('401 -> yetkisiz; 5xx ve bozuk govde -> sunucu; ag hatasi -> ag', async () => {
    expect(await arkaplanVerisiGetir(uc, ANAHTAR, yanit({ hata: 'yetkisiz' }, 401))).toEqual({
      tur: 'yetkisiz',
    })
    expect(await arkaplanVerisiGetir(uc, ANAHTAR, yanit({}, 500))).toEqual({
      tur: 'hata',
      neden: 'sunucu',
    })
    expect(await arkaplanVerisiGetir(uc, ANAHTAR, () => Promise.reject(new Error('ag')))).toEqual({
      tur: 'hata',
      neden: 'ag',
    })
    expect(await arkaplanVerisiGetir(uc, ANAHTAR, yanit({ surum: 2 }))).toEqual({
      tur: 'hata',
      neden: 'sunucu',
    })
    expect(
      await arkaplanVerisiGetir(uc, ANAHTAR, () =>
        Promise.resolve(new Response('{bozuk', { status: 200 })),
      ),
    ).toEqual({
      tur: 'hata',
      neden: 'sunucu',
    })
  })

  it('zaman asiminda istegi iptal eder ve zaman_asimi doner', async () => {
    let yakalananSignal: AbortSignal | undefined
    const sonuc = await arkaplanVerisiGetir(
      uc,
      ANAHTAR,
      (_url, init) => {
        yakalananSignal = init?.signal ?? undefined
        return new Promise<Response>(() => {
          // Asılı kalan bağlantı simülasyonu
        })
      },
      { zamanAsimiMs: 20 },
    )
    expect(sonuc).toEqual({ tur: 'hata', neden: 'zaman_asimi' })
    expect(yakalananSignal?.aborted).toBe(true)

    const govdeZamanAsimi = await arkaplanVerisiGetir(
      uc,
      ANAHTAR,
      () =>
        Promise.resolve({
          status: 200,
          ok: true,
          json: () => new Promise<unknown>(() => {}),
        } as unknown as Response),
      { zamanAsimiMs: 20 },
    )
    expect(govdeZamanAsimi).toEqual({ tur: 'hata', neden: 'zaman_asimi' })
  })

  it('dis AbortSignal iptal edildiginde ag hatasi olarak sonlanir ve cevrimdisi durumu ayirt eder', async () => {
    const denetleyici = new AbortController()
    denetleyici.abort('kullanici_iptali')
    expect(
      await arkaplanVerisiGetir(uc, ANAHTAR, yanit({ surum: 1, sunucuZamani: 'z', veri: {} }), {
        signal: denetleyici.signal,
      }),
    ).toEqual({ tur: 'hata', neden: 'ag' })

    await cevrimdisiIken(async () => {
      expect(await arkaplanVerisiGetir(uc, ANAHTAR)).toEqual({
        tur: 'hata',
        neden: 'cevrimdisi',
      })
      expect(
        await arkaplanVerisiGetir(uc, ANAHTAR, () => Promise.reject(new Error('offline'))),
      ).toEqual({
        tur: 'hata',
        neden: 'cevrimdisi',
      })
    })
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

  it('zaman asiminda zaman_asimi ve cevrimdisi iken cevrimdisi doner', async () => {
    let yakalananSignal: AbortSignal | undefined
    const sonuc = await isaretGonder(
      uc,
      ANAHTAR,
      ornek,
      (_url, init) => {
        yakalananSignal = init?.signal ?? undefined
        return new Promise<Response>(() => {
          // Asılı kalan POST simülasyonu
        })
      },
      { zamanAsimiMs: 20 },
    )
    expect(sonuc).toBe('zaman_asimi')
    expect(yakalananSignal?.aborted).toBe(true)

    await cevrimdisiIken(async () => {
      expect(await isaretGonder(uc, ANAHTAR, ornek)).toBe('cevrimdisi')
      expect(
        await isaretGonder(uc, ANAHTAR, ornek, () => Promise.reject(new Error('offline'))),
      ).toBe('cevrimdisi')
    })

    const oncedenIptal = new AbortController()
    oncedenIptal.abort('iptal')
    expect(
      await isaretGonder(uc, ANAHTAR, ornek, () => Promise.resolve(new Response('{}')), {
        signal: oncedenIptal.signal,
      }),
    ).toBe('hata')

    const ortaIptal = new AbortController()
    const istek = isaretGonder(uc, ANAHTAR, ornek, () => new Promise<Response>(() => {}), {
      signal: ortaIptal.signal,
      zamanAsimiMs: 5_000,
    })
    ortaIptal.abort('iptal')
    expect(await istek).toBe('hata')
  })
})

describe('iyimserIsaret', () => {
  it('bos islem listesinde girdi referansini oldugu gibi korur', () => {
    const girdi = apiVerisiniGirdiyeCevir(ornekVeri)
    expect(iyimserIsaretleriUygula(girdi, [])).toBe(girdi)
  })

  it('yeni isaret ekler, mevcudu gunceller, null ile siler ve coklu hedefi sirayla uygular', () => {
    const temel = apiVerisiniGirdiyeCevir(ornekVeri)

    // 1. Yeni işaret ekleme (g2) + mevcut işareti güncelleme (g1) eşzamanlı
    const islemler: IyimserIslem[] = [
      {
        id: 1,
        hedefId: 'g1',
        hedefBaslik: 'Adım',
        isaretler: [{ goal_id: 'g1', tarih: '2026-12-12', deger: 10500, not: 'akşam yürüyüşü' }],
        durum: 'onaylandi',
        onayNesli: 1,
      },
      {
        id: 2,
        hedefId: 'g2',
        hedefBaslik: 'Okuma',
        isaretler: [{ goal_id: 'g2', tarih: '2026-12-12', deger: 35 }],
        durum: 'gonderiliyor',
        onayNesli: null,
      },
    ]

    const guncel = iyimserIsaretleriUygula(temel, islemler)
    expect(temel.isaretler).toHaveLength(1)
    expect(guncel.isaretler).toEqual([
      { hedefId: 'g1', tarih: '2026-12-12', deger: 10500, not: 'akşam yürüyüşü' },
      { hedefId: 'g2', tarih: '2026-12-12', deger: 35, not: '' },
    ])

    // 2. Silme (deger: null) sonradan gelirse ilgili hedef işaretini kaldırır, diğer hedefe dokunmaz
    const silmeSonrasi = iyimserIsaretleriUygula(temel, [
      ...islemler,
      {
        id: 3,
        hedefId: 'g1',
        hedefBaslik: 'Adım',
        isaretler: [{ goal_id: 'g1', tarih: '2026-12-12', deger: null }],
        durum: 'gonderiliyor',
        onayNesli: null,
      },
    ])
    expect(silmeSonrasi.isaretler).toEqual([
      { hedefId: 'g2', tarih: '2026-12-12', deger: 35, not: '' },
    ])

    // 3. Temel girdide aynı (hedefId, tarih) için birden fazla kayıt varsa hepsi temizlenir
    const ciftKayitli = {
      ...temel,
      isaretler: [
        ...temel.isaretler,
        { hedefId: 'g1', tarih: temel.isaretler[0]!.tarih, deger: 8000, not: 'eski' },
      ],
    }
    const tekilSonuc = iyimserIsaretleriUygula(ciftKayitli, [
      {
        id: 4,
        hedefId: 'g1',
        hedefBaslik: 'Adım',
        isaretler: [{ goal_id: 'g1', tarih: '2026-12-12', deger: 10000 }],
        durum: 'gonderiliyor',
        onayNesli: null,
      },
    ])
    expect(tekilSonuc.isaretler).toEqual([
      { hedefId: 'g1', tarih: '2026-12-12', deger: 10000, not: '' },
    ])
  })

  it('onaylanmisIslemleriTemizle yalnizca onayNesli < tamamlananNesil olanlari kaldirir', () => {
    const islemler: IyimserIslem[] = [
      {
        id: 1,
        hedefId: 'g1',
        hedefBaslik: 'Adım',
        isaretler: [],
        durum: 'onaylandi',
        onayNesli: 2,
      },
      {
        id: 2,
        hedefId: 'g2',
        hedefBaslik: 'Okuma',
        isaretler: [],
        durum: 'onaylandi',
        onayNesli: 3,
      },
      {
        id: 3,
        hedefId: 'g3',
        hedefBaslik: 'Su',
        isaretler: [],
        durum: 'gonderiliyor',
        onayNesli: null,
      },
    ]

    // Nesil 2 tamamlandığında hiçbir işlem silinmemeli (aynı nesilde onaylanan henüz taze GET görmedi)
    expect(onaylanmisIslemleriTemizle(islemler, 2)).toBe(islemler)

    // Nesil 3 tamamlandığında yalnızca onayNesli === 2 olan temizlenir
    const kalan = onaylanmisIslemleriTemizle(islemler, 3)
    expect(kalan.map((i) => i.id)).toEqual([2, 3])
  })

  it('tekrarDenenebilirMi ve isaretHataMesaji tum hata nedenlerini dogru isler', () => {
    expect(tekrarDenenebilirMi('hata')).toBe(true)
    expect(tekrarDenenebilirMi('zaman_asimi')).toBe(true)
    expect(tekrarDenenebilirMi('cevrimdisi')).toBe(true)
    expect(tekrarDenenebilirMi('kapsam_yok')).toBe(false)
    expect(tekrarDenenebilirMi('yetkisiz')).toBe(false)

    expect(isaretHataMesaji('kapsam_yok', 'Adım')).toBe(
      'Adım: bu anahtarın tik izni yok — değişiklik geri alındı. Panelden yeni Lively anahtarı oluştur.',
    )
    expect(isaretHataMesaji('yetkisiz', 'Adım')).toBe(
      'Adım: cihaz anahtarı geçersiz veya iptal edilmiş — değişiklik geri alındı.',
    )
    expect(isaretHataMesaji('cevrimdisi', 'Adım')).toBe(
      'Adım kaydedilemedi (internet bağlantısı yok) — değişiklik geri alındı.',
    )
    expect(isaretHataMesaji('zaman_asimi', 'Adım')).toBe(
      'Adım kaydedilemedi (sunucu yanıt vermedi) — değişiklik geri alındı.',
    )
    expect(isaretHataMesaji('hata', 'Adım')).toBe('Adım kaydedilemedi — değişiklik geri alındı.')
  })
})

describe('zamanlayici', () => {
  it('sonrakiDakikaBeklemeMs tam sinirda ve ara anlarda [50, 60_050] araliginda kalir', () => {
    expect(sonrakiDakikaBeklemeMs(0)).toBe(60_050)
    expect(sonrakiDakikaBeklemeMs(120_000)).toBe(60_050)
    expect(sonrakiDakikaBeklemeMs(30_000)).toBe(30_050)
    expect(sonrakiDakikaBeklemeMs(59_999)).toBe(51)

    for (const ornek of [0, 1, 50, 12_345, 59_950, 59_999, 60_000]) {
      const bekleme = sonrakiDakikaBeklemeMs(ornek)
      expect(bekleme).toBeGreaterThanOrEqual(50)
      expect(bekleme).toBeLessThanOrEqual(60_050)
    }
  })

  it('sonrakiYoklamaBeklemeMs kalan sureyi verir, gecmis zamanlarda 0 doner', () => {
    expect(sonrakiYoklamaBeklemeMs(1_000, 5_500)).toBe(4_500)
    expect(sonrakiYoklamaBeklemeMs(5_500, 5_500)).toBe(0)
    expect(sonrakiYoklamaBeklemeMs(8_000, 5_500)).toBe(0)
  })
})

describe('ozetAl', () => {
  it('ayni mantiksal gunde ayni referansi doner; 04:00 gun donumunde ve yeni Girdide yeniden hesaplar', () => {
    const girdi = apiVerisiniGirdiyeCevir(ornekVeri)

    // Europe/Istanbul (UTC+3), gunBaslangici = 04:00
    const oglen = Date.parse('2026-12-12T12:00:00+03:00')
    const geceYarisiSonrasi = Date.parse('2026-12-13T03:59:00+03:00')
    const yeniGunBaslangici = Date.parse('2026-12-13T04:00:00+03:00')
    const yeniGunSabah = Date.parse('2026-12-13T09:15:00+03:00')

    const ozet1 = ozetAl(girdi, oglen)
    const ozet2 = ozetAl(girdi, geceYarisiSonrasi)
    expect(ozet1.bugun).toBe('2026-12-12')
    expect(ozet2).toBe(ozet1)

    const ozet3 = ozetAl(girdi, yeniGunBaslangici)
    expect(ozet3).not.toBe(ozet1)
    expect(ozet3.bugun).toBe('2026-12-13')
    expect(ozetAl(girdi, yeniGunSabah)).toBe(ozet3)

    // İyimser işaret ile yeni Girdi referansı oluştuğunda aynı anda hemen yeniden hesaplanır
    const iyimserGirdi = iyimserIsaretleriUygula(girdi, [
      {
        id: 1,
        hedefId: 'g1',
        hedefBaslik: 'Adım',
        isaretler: [{ goal_id: 'g1', tarih: '2026-12-12', deger: 12000 }],
        durum: 'gonderiliyor',
        onayNesli: null,
      },
    ])
    const iyimserOzet = ozetAl(iyimserGirdi, oglen)
    expect(iyimserOzet).not.toBe(ozet1)
    expect(iyimserOzet.gunlukKartlar.find((k) => k.hedefId === 'g1')?.deger).toBe(12000)
  })

  it('gece tasmasi: blok surerken dunu gosterir, bitince (aradan 45 dk gecince) yeniden hesaplar', () => {
    const veri = (tarih: string | null | undefined) =>
      apiVerisiniGirdiyeCevir({
        ...ornekVeri,
        ayarlar: {
          gun_baslangici: '04:00',
          uyanik_baslangic: '08:00',
          uyanik_bitis: '24:00',
          gece_baslangici: '23:00',
          saat_dilimi: 'Europe/Istanbul',
          ...(tarih === undefined ? {} : { gece_tasmasi_baslangic: tarih }),
        },
        sessions: [
          {
            kategori: 'ders',
            uygulama: null,
            baslangic: '2026-12-13T03:00:00+03:00',
            bitis: '2026-12-13T04:30:00+03:00',
          },
        ],
      })
    const an = (saat: string) => Date.parse(`2026-12-13T${saat}+03:00`)

    const acik = veri('2026-12-01')
    const gece = ozetAl(acik, an('03:30:00'))
    expect(ozetAl(acik, an('05:15:00'))).toBe(gece)
    expect(gece.bugun).toBe('2026-12-12')
    expect(ozetAl(acik, an('05:16:00')).bugun).toBe('2026-12-13')

    // Eski sunucu (alan yok) ve kapali kural: saat siniri.
    expect(ozetAl(veri(undefined), an('04:10:00')).bugun).toBe('2026-12-13')
    expect(ozetAl(veri(null), an('04:10:00')).bugun).toBe('2026-12-13')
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

  it('bozuk kaydi, gecersiz alan tiplerini veya depo hatasini guvenle isler', () => {
    const { m, depo } = sahteDepo()
    m.set('checkpaper:arkaplan:v1:ck_0123abcd', '{bozuk')
    expect(onbellekOku('ck_0123abcd', depo)).toBeNull()

    m.set(
      'checkpaper:arkaplan:v1:ck_0123abcd',
      JSON.stringify({ alindi: 'yanlis', sunucuZamani: 'z', veri: ornekVeri }),
    )
    expect(onbellekOku('ck_0123abcd', depo)).toBeNull()

    m.set(
      'checkpaper:arkaplan:v1:ck_0123abcd',
      JSON.stringify({ alindi: 1, sunucuZamani: 123, veri: ornekVeri }),
    )
    expect(onbellekOku('ck_0123abcd', depo)).toBeNull()

    expect(onbellekOku('ck_0123abcd', null)).toBeNull()

    const kotaHataDepo = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
      removeItem: () => {
        throw new Error('SecurityError')
      },
    } as unknown as Storage
    expect(() =>
      onbellekYaz('ck_0123abcd', { alindi: 1, sunucuZamani: 'z', veri: ornekVeri }, kotaHataDepo),
    ).not.toThrow()
    expect(() => onbellekSil('ck_0123abcd', kotaHataDepo)).not.toThrow()
  })

  it('onbellekteki ham veride gorevler yoksa bos liste, varsa gorevleri cevirir', () => {
    const { depo } = sahteDepo()
    const onek = anahtardanOnek(ANAHTAR)

    onbellekYaz(onek, { alindi: 1, sunucuZamani: 'z', veri: ornekVeri }, depo)
    expect(gorevleriCevir(onbellekOku(onek, depo)?.veri)).toEqual([])

    const gorevliVeri = {
      ...ornekVeri,
      gorevler: [
        {
          id: 't1',
          baslik: 'Fatura öde',
          is_adi: 'Ev',
          gun: '2026-12-12',
          hafta: null,
          son_tarih: null,
          tahmini_dk: 10,
          zorluk: 'kolay',
          tekrar: 'gunluk',
          yapildi: null,
          olusturuldu: '2026-12-12T08:00:00Z',
        },
      ],
    }
    onbellekYaz(onek, { alindi: 2, sunucuZamani: 'z', veri: gorevliVeri }, depo)
    const okunan = gorevleriCevir(onbellekOku(onek, depo)?.veri)
    expect(okunan).toHaveLength(1)
    expect(okunan[0]).toMatchObject({ id: 't1', baslik: 'Fatura öde', tekrar: 'gunluk' })
  })
})

describe('gorevleriCevir', () => {
  it('gorevler alani yoksa veya gecersizse hata firlatmaz, bos dizi doner', () => {
    expect(gorevleriCevir(ornekVeri)).toEqual([])
    expect(gorevleriCevir({ ...ornekVeri, gorevler: null })).toEqual([])
    expect(gorevleriCevir({ ...ornekVeri, gorevler: 'bozuk' })).toEqual([])
    expect(gorevleriCevir(null)).toEqual([])
    expect(gorevleriCevir(undefined)).toEqual([])
  })

  it('gecerli gorevleri cevirir, aciklama alanini bos string olarak doldurur', () => {
    const sonuc = gorevleriCevir({
      ...ornekVeri,
      gorevler: [
        {
          id: 't1',
          baslik: 'Raporu gönder',
          is_adi: 'CheckPaper',
          gun: '2026-12-12',
          hafta: null,
          son_tarih: '2026-12-12T15:00:00+03:00',
          tahmini_dk: 30,
          zorluk: 'orta',
          tekrar: 'haftalik',
          yapildi: null,
          olusturuldu: '2026-12-12T07:00:00Z',
        },
      ],
    })
    expect(sonuc).toEqual([
      {
        id: 't1',
        baslik: 'Raporu gönder',
        isAdi: 'CheckPaper',
        aciklama: '',
        gun: '2026-12-12',
        hafta: null,
        sonTarihMs: Date.parse('2026-12-12T15:00:00+03:00'),
        tahminiDk: 30,
        zorluk: 'orta',
        tekrar: 'haftalik',
        yapildiMs: null,
        olusturulduMs: Date.parse('2026-12-12T07:00:00Z'),
      },
    ])
  })

  it('tek bir bozuk gorev satirini atlar, gecerli satirlari korur', () => {
    const sonuc = gorevleriCevir({
      ...ornekVeri,
      gorevler: [
        null,
        {
          id: 'bozuk-tarih',
          baslik: 'Bozuk gün',
          is_adi: '',
          gun: '2026-02-30',
          hafta: null,
          son_tarih: null,
          tahmini_dk: null,
          zorluk: null,
          tekrar: null,
          yapildi: null,
          olusturuldu: '2026-12-12T07:00:00Z',
        },
        {
          id: 'bozuk-tekrar',
          baslik: 'Bozuk tekrar',
          is_adi: '',
          gun: '2026-12-12',
          hafta: null,
          son_tarih: null,
          tahmini_dk: null,
          zorluk: null,
          tekrar: 'aylik',
          yapildi: null,
          olusturuldu: '2026-12-12T07:00:00Z',
        },
        {
          id: 'gecerli',
          baslik: 'Sağlam görev',
          is_adi: null,
          gun: '2026-12-12',
          hafta: null,
          son_tarih: null,
          tahmini_dk: null,
          zorluk: null,
          tekrar: null,
          yapildi: null,
          olusturuldu: '2026-12-12T08:00:00Z',
        },
      ],
    })
    expect(sonuc).toHaveLength(1)
    expect(sonuc[0]).toMatchObject({ id: 'gecerli', baslik: 'Sağlam görev', isAdi: '' })
  })
})

describe('gorevOzetiAl', () => {
  const ayarlar: Pick<Ayarlar, 'gunBaslangici' | 'saatDilimi'> = {
    gunBaslangici: '04:00',
    saatDilimi: 'Europe/Istanbul',
  }

  it('ayni gunde ve son tarih gecilmeden ayni referansi doner; son tarih ve gun donumunde yenilenir', () => {
    const gorevler = gorevleriCevir({
      ...ornekVeri,
      gorevler: [
        {
          id: 't2',
          baslik: 'Geç görev',
          is_adi: '',
          gun: '2026-12-12',
          hafta: null,
          son_tarih: '2026-12-12T18:00:00+03:00',
          tahmini_dk: null,
          zorluk: null,
          tekrar: null,
          yapildi: null,
          olusturuldu: '2026-12-12T08:00:00Z',
        },
        {
          id: 't1',
          baslik: 'Erken görev',
          is_adi: 'İş',
          gun: '2026-12-12',
          hafta: null,
          son_tarih: '2026-12-12T15:00:00+03:00',
          tahmini_dk: null,
          zorluk: null,
          tekrar: null,
          yapildi: null,
          olusturuldu: '2026-12-12T09:00:00Z',
        },
      ],
    })

    const sabah = Date.parse('2026-12-12T10:00:00+03:00')
    const ogle = Date.parse('2026-12-12T14:59:00+03:00')
    const sonTarihSonrasi = Date.parse('2026-12-12T15:00:00+03:00')

    const ozet1 = gorevOzetiAl(gorevler, gunAnahtariYap('2026-12-12'), sabah, ayarlar)
    expect(gorevOzetiAl(gorevler, gunAnahtariYap('2026-12-12'), ogle, ayarlar)).toBe(ozet1)
    expect(ozet1.acik.map((o) => o.gorev.id)).toEqual(['t1', 't2'])
    expect(ozet1.acik[0]?.geciken).toBe(false)

    const ozet2 = gorevOzetiAl(gorevler, gunAnahtariYap('2026-12-12'), sonTarihSonrasi, ayarlar)
    expect(ozet2).not.toBe(ozet1)
    expect(ozet2.acik[0]).toMatchObject({ geciken: true })

    const ertesiGun = gorevOzetiAl(
      gorevler,
      gunAnahtariYap('2026-12-13'),
      Date.parse('2026-12-13T09:00:00+03:00'),
      ayarlar,
    )
    expect(ertesiGun).not.toBe(ozet2)
  })
})
