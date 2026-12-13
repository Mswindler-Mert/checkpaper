import { describe, expect, it } from 'vitest'

import {
  CRON_BASLIGI,
  EN_COK_KULLANICI,
  cekiciIstegiIsle,
  gizliEsitMi,
  type CekiciBagimliliklari,
  type EsitleGirdisi,
  type KullaniciAyari,
} from './handler.ts'
import {
  HEVY_EN_COK_SAYFA,
  KaynakHatasi,
  chessComOyunlariGetir,
  hevyAntrenmanlariGetir,
  type FetchFn,
} from './kaynaklar.ts'

const GIZLI = 'cron-gizli-degeri-en-az-16'
const SIMDI = new Date('2026-12-14T09:00:00.000Z')
const HEVY_KULLANICI = '11111111-1111-4111-8111-111111111111'
const BASKA_KULLANICI = '22222222-2222-4222-8222-222222222222'

const kullanici = (ek: Partial<KullaniciAyari> = {}): KullaniciAyari => ({
  userId: HEVY_KULLANICI,
  gunBaslangici: '04:00',
  saatDilimi: 'Europe/Istanbul',
  chessComKullanici: null,
  hevyEtkin: false,
  ...ek,
})

interface Cagrilar {
  esitle: EsitleGirdisi[]
  chess: Array<{ kullanici: string; aylar: unknown }>
  hevy: number[]
}

function bagimliliklar(
  ek: Partial<CekiciBagimliliklari> = {},
  kullanicilar: KullaniciAyari[] = [],
): { bag: CekiciBagimliliklari; cagrilar: Cagrilar; loglar: string[] } {
  const cagrilar: Cagrilar = { esitle: [], chess: [], hevy: [] }
  const loglar: string[] = []
  const bag: CekiciBagimliliklari = {
    cronGizli: GIZLI,
    hevyKullaniciId: HEVY_KULLANICI,
    kullanicilar: () => Promise.resolve(kullanicilar),
    chessComOyunlari: (k, aylar) => {
      cagrilar.chess.push({ kullanici: k, aylar })
      return Promise.resolve([{ uuid: 'o1', end_time: Date.parse('2026-12-13T12:00:00Z') / 1000 }])
    },
    hevyAntrenmanlari: (baslangicMs) => {
      cagrilar.hevy.push(baslangicMs)
      return Promise.resolve({
        antrenmanlar: [{ id: 'w1', title: 'Push 1', start_time: '2026-12-13T10:00:00Z' }],
        tam: true,
      })
    },
    esitle: (girdi) => {
      cagrilar.esitle.push(girdi)
      return Promise.resolve(girdi.satirlar.length)
    },
    simdi: () => SIMDI,
    log: (m) => loglar.push(m),
    ...ek,
  }
  return { bag, cagrilar, loglar }
}

const istek = (baslik: string | null = GIZLI, init: RequestInit = {}): Request =>
  new Request('https://x.test/functions/v1/cekici', {
    method: 'POST',
    ...init,
    headers: baslik === null ? {} : { [CRON_BASLIGI]: baslik },
  })

describe('cekici yetkilendirme', () => {
  it('POST olmayan istekleri 405 ile reddeder', async () => {
    const { bag } = bagimliliklar()
    const yanit = await cekiciIstegiIsle(
      new Request('https://x.test/functions/v1/cekici', { method: 'GET' }),
      bag,
    )
    expect(yanit.status).toBe(405)
    expect(yanit.headers.get('allow')).toBe('POST')
  })

  it('gizli tanımsız veya kısaysa hiçbir şey işlemeden 503 döner', async () => {
    for (const cronGizli of [undefined, '', 'kisa']) {
      const { bag, cagrilar } = bagimliliklar({ cronGizli }, [
        kullanici({ chessComKullanici: 'abc' }),
      ])
      const yanit = await cekiciIstegiIsle(istek(cronGizli ?? ''), bag)
      expect(yanit.status).toBe(503)
      expect(cagrilar.esitle).toHaveLength(0)
    }
  })

  it('başlıksız veya yanlış gizliyle 401 döner ve veriye dokunmaz', async () => {
    const { bag, cagrilar } = bagimliliklar({}, [kullanici({ chessComKullanici: 'abc' })])
    for (const baslik of [null, '', 'yanlis', `${GIZLI}x`, GIZLI.slice(0, -1)]) {
      const yanit = await cekiciIstegiIsle(istek(baslik), bag)
      expect(yanit.status).toBe(401)
    }
    expect(cagrilar.esitle).toHaveLength(0)
    expect(cagrilar.chess).toHaveLength(0)
  })

  it('gizliEsitMi yalnız özdeş metinlerde true döner', async () => {
    expect(await gizliEsitMi('a'.repeat(20), 'a'.repeat(20))).toBe(true)
    expect(await gizliEsitMi('a'.repeat(20), 'a'.repeat(19) + 'b')).toBe(false)
    expect(await gizliEsitMi('', 'x')).toBe(false)
  })

  it('gövdeyi doğrular: geriGun sınırları, bozuk JSON ve büyük gövde', async () => {
    const { bag } = bagimliliklar()
    const dene = (govde: string) => cekiciIstegiIsle(istek(GIZLI, { body: govde }), bag)
    expect((await dene('{"geriGun":0}')).status).toBe(400)
    expect((await dene('{"geriGun":36}')).status).toBe(400)
    expect((await dene('{"geriGun":"3"}')).status).toBe(400)
    expect((await dene('{bozuk')).status).toBe(400)
    expect((await dene(`{"x":"${'a'.repeat(2000)}"}`)).status).toBe(413)
    expect((await dene('{"geriGun":14}')).status).toBe(200)
    expect((await dene('')).status).toBe(200)
  })
})

describe('cekici Chess.com esitleme', () => {
  it('kullanıcı adını küçük harfe çevirip oyun sayısını satranc_oyun olarak yazar', async () => {
    const { bag, cagrilar } = bagimliliklar({}, [kullanici({ chessComKullanici: 'MertSatranc' })])
    const yanit = await cekiciIstegiIsle(istek(), bag)
    expect(yanit.status).toBe(200)
    expect(cagrilar.chess[0]?.kullanici).toBe('mertsatranc')
    expect(cagrilar.esitle).toHaveLength(1)
    expect(cagrilar.esitle[0]).toMatchObject({
      userId: HEVY_KULLANICI,
      kaynak: 'chess_com',
      metrikler: ['satranc_oyun'],
      ilk: '2026-12-12',
      son: '2026-12-14',
      eksikleriSil: true,
      satirlar: [{ tarih: '2026-12-13', metrik: 'satranc_oyun', deger: 1 }],
    })
  })

  it('ay başında hem önceki hem cari ay arşivini ister', async () => {
    const { bag, cagrilar } = bagimliliklar({ simdi: () => new Date('2026-12-01T09:00:00Z') }, [
      kullanici({ chessComKullanici: 'abc' }),
    ])
    await cekiciIstegiIsle(istek(), bag)
    expect(cagrilar.chess[0]?.aylar).toEqual([
      { yil: 2026, ay: 11 },
      { yil: 2026, ay: 12 },
    ])
  })

  it('Chess.com hatasında esitleme yapmaz (mevcut veri silinmez) ve sonraki kullanıcıya geçer', async () => {
    let sayac = 0
    const { bag, cagrilar } = bagimliliklar(
      {
        chessComOyunlari: () => {
          sayac += 1
          return sayac === 1
            ? Promise.reject(new KaynakHatasi('chess_com_limit'))
            : Promise.resolve([])
        },
      },
      [
        kullanici({ userId: BASKA_KULLANICI, chessComKullanici: 'birinci' }),
        kullanici({ chessComKullanici: 'ikinci' }),
      ],
    )
    const yanit = await cekiciIstegiIsle(istek(), bag)
    const govde = (await yanit.json()) as { sonuc: { chess_com: Record<string, unknown> } }
    expect(govde.sonuc.chess_com).toEqual({ tamam: 1, hata: 1, hataKodlari: ['chess_com_limit'] })
    expect(cagrilar.esitle).toHaveLength(1)
    expect(cagrilar.esitle[0]?.userId).toBe(HEVY_KULLANICI)
  })

  it('kullanıcı adı olmayan kullanıcı için Chess.com çağrılmaz', async () => {
    const { bag, cagrilar } = bagimliliklar({}, [kullanici({ hevyEtkin: false })])
    await cekiciIstegiIsle(istek(), bag)
    expect(cagrilar.chess).toHaveLength(0)
    expect(cagrilar.esitle).toHaveLength(0)
  })

  it('geriGun gövdeden okunur ve pencereyi genişletir', async () => {
    const { bag, cagrilar } = bagimliliklar({}, [kullanici({ chessComKullanici: 'abc' })])
    await cekiciIstegiIsle(istek(GIZLI, { body: '{"geriGun":10}' }), bag)
    expect(cagrilar.esitle[0]?.ilk).toBe('2026-12-05')
  })
})

describe('cekici Hevy izolasyonu ve esitleme', () => {
  it('HEVY_USER_ID eşleşen ve hevy_etkin açık kullanıcı için tür metrikleriyle yazar', async () => {
    const { bag, cagrilar } = bagimliliklar({}, [kullanici({ hevyEtkin: true })])
    const yanit = await cekiciIstegiIsle(istek(), bag)
    expect(yanit.status).toBe(200)
    expect(cagrilar.hevy).toHaveLength(1)
    expect(cagrilar.esitle[0]).toMatchObject({
      kaynak: 'hevy',
      eksikleriSil: true,
      satirlar: [
        { tarih: '2026-12-13', metrik: 'antrenman_push', deger: 1 },
        { tarih: '2026-12-13', metrik: 'antrenman_sayisi', deger: 1 },
      ],
    })
    expect(cagrilar.esitle[0]?.metrikler).toEqual([
      'antrenman_sayisi',
      'antrenman_push',
      'antrenman_pull',
      'antrenman_bacak',
    ])
  })

  it('başka bir hesap hevy_etkin açsa bile Hevy API çağrılmaz', async () => {
    const { bag, cagrilar } = bagimliliklar({}, [
      kullanici({ userId: BASKA_KULLANICI, hevyEtkin: true }),
    ])
    await cekiciIstegiIsle(istek(), bag)
    expect(cagrilar.hevy).toHaveLength(0)
    expect(cagrilar.esitle).toHaveLength(0)
  })

  it('hevy_etkin kapalıysa HEVY_USER_ID hesabı için de çağrılmaz', async () => {
    const { bag, cagrilar } = bagimliliklar({}, [kullanici({ hevyEtkin: false })])
    await cekiciIstegiIsle(istek(), bag)
    expect(cagrilar.hevy).toHaveLength(0)
  })

  it('Hevy yapılandırılmamışsa (HEVY_USER_ID yok veya geçersiz) varsayılan olarak kapalıdır', async () => {
    for (const hevyKullaniciId of [null, 'uuid-degil']) {
      const { bag, cagrilar } = bagimliliklar({ hevyKullaniciId }, [
        kullanici({ userId: 'uuid-degil', hevyEtkin: true }),
        kullanici({ hevyEtkin: true }),
      ])
      const yanit = await cekiciIstegiIsle(istek(), bag)
      const govde = (await yanit.json()) as { sonuc: { hevy: { kapali?: boolean } } }
      expect(cagrilar.hevy).toHaveLength(0)
      expect(govde.sonuc.hevy.kapali).toBe(true)
    }
  })

  it('sayfa sınırına takılan (tam=false) okumada eksik satırları silmez', async () => {
    const { bag, cagrilar } = bagimliliklar(
      { hevyAntrenmanlari: () => Promise.resolve({ antrenmanlar: [], tam: false }) },
      [kullanici({ hevyEtkin: true })],
    )
    await cekiciIstegiIsle(istek(), bag)
    expect(cagrilar.esitle[0]?.eksikleriSil).toBe(false)
  })

  it('Hevy yetki hatası esitleme yapmaz ve Chess.com akışını bozmaz', async () => {
    const { bag, cagrilar } = bagimliliklar(
      { hevyAntrenmanlari: () => Promise.reject(new KaynakHatasi('hevy_yetki')) },
      [kullanici({ hevyEtkin: true, chessComKullanici: 'abc' })],
    )
    const yanit = await cekiciIstegiIsle(istek(), bag)
    const govde = (await yanit.json()) as {
      sonuc: { chess_com: { tamam: number }; hevy: { hata: number; hataKodlari: string[] } }
    }
    expect(govde.sonuc.chess_com.tamam).toBe(1)
    expect(govde.sonuc.hevy).toMatchObject({ hata: 1, hataKodlari: ['hevy_yetki'] })
    expect(cagrilar.esitle.map((e) => e.kaynak)).toEqual(['chess_com'])
  })

  it('esitleme (veritabanı) hatası yanıta ve loga ayrıntı sızdırmaz', async () => {
    const { bag, loglar } = bagimliliklar(
      { esitle: () => Promise.reject(new Error('permission denied for secret_tablo')) },
      [kullanici({ chessComKullanici: 'abc' })],
    )
    const yanit = await cekiciIstegiIsle(istek(), bag)
    const metin = await yanit.text()
    expect(metin).toContain('beklenmeyen')
    expect(metin).not.toContain('secret_tablo')
    expect(loglar.join(' ')).not.toContain('secret_tablo')
    expect(metin).not.toContain(HEVY_KULLANICI)
  })

  it('kullanıcı listesi okunamazsa 500 döner', async () => {
    const { bag } = bagimliliklar({ kullanicilar: () => Promise.reject(new Error('db')) })
    expect((await cekiciIstegiIsle(istek(), bag)).status).toBe(500)
  })

  it(`bir çalıştırmada en çok ${EN_COK_KULLANICI} kullanıcı işlenir`, async () => {
    const cok = Array.from({ length: EN_COK_KULLANICI + 5 }, (_, i) =>
      kullanici({
        userId: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
        chessComKullanici: 'abc',
      }),
    )
    const { bag, cagrilar } = bagimliliklar({}, cok)
    const yanit = await cekiciIstegiIsle(istek(), bag)
    expect(cagrilar.chess).toHaveLength(EN_COK_KULLANICI)
    expect(((await yanit.json()) as { atlanan: number }).atlanan).toBe(5)
  })
})

// ---------------------------------------------------------------------------
//  HTTP istemcileri (sahte fetch)
// ---------------------------------------------------------------------------

interface SahteIstek {
  url: string
  basliklar: Record<string, string>
}

function sahteFetch(yanitlar: Array<Response | Error | ((url: string) => Response)>): {
  fetchFn: FetchFn
  istekler: SahteIstek[]
} {
  const istekler: SahteIstek[] = []
  let sira = 0
  const fetchFn: FetchFn = (url, init) => {
    istekler.push({ url, basliklar: init?.headers as Record<string, string> })
    const yanit = yanitlar[sira] ?? yanitlar.at(-1)
    sira += 1
    if (yanit instanceof Error) return Promise.reject(yanit)
    if (typeof yanit === 'function') return Promise.resolve(yanit(url))
    return Promise.resolve(yanit?.clone() ?? new Response(null, { status: 500 }))
  }
  return { fetchFn, istekler }
}

const jsonYanit = (govde: unknown, status = 200) =>
  new Response(JSON.stringify(govde), { status, headers: { 'content-type': 'application/json' } })

describe('Chess.com istemcisi', () => {
  it('açıklayıcı User-Agent gönderir ve ay arşivlerini sırayla okur', async () => {
    const { fetchFn, istekler } = sahteFetch([
      jsonYanit({ games: [{ uuid: 'a', url: 'u1', end_time: 100, pgn: 'GİZLİ' }] }),
      jsonYanit({ games: [{ uuid: 'b', end_time: 200 }] }),
    ])
    const oyunlar = await chessComOyunlariGetir(fetchFn, 'abc_1', [
      { yil: 2026, ay: 11 },
      { yil: 2026, ay: 12 },
    ])
    expect(oyunlar).toEqual([
      { uuid: 'a', url: 'u1', end_time: 100 },
      { uuid: 'b', url: null, end_time: 200 },
    ])
    expect(istekler.map((i) => i.url)).toEqual([
      'https://api.chess.com/pub/player/abc_1/games/2026/11',
      'https://api.chess.com/pub/player/abc_1/games/2026/12',
    ])
    expect(istekler[0]?.basliklar['user-agent']).toMatch(/^checkpaper-sync\/1\.0 \(/)
    expect(JSON.stringify(istekler)).not.toContain('@')
  })

  it('geçersiz kullanıcı adını ağ çağrısı yapmadan reddeder', async () => {
    const { fetchFn, istekler } = sahteFetch([jsonYanit({ games: [] })])
    for (const ad of ['ab', 'a/b', '../x', 'a b', 'ç'.repeat(5), 'x'.repeat(26)]) {
      await expect(
        chessComOyunlariGetir(fetchFn, ad, [{ yil: 2026, ay: 12 }]),
      ).rejects.toMatchObject({
        kod: 'chess_com_kullanici_gecersiz',
      })
    }
    expect(istekler).toHaveLength(0)
  })

  it('ay arşivi 404 ise kullanıcıyı arşiv listesiyle doğrular: varsa ay boştur', async () => {
    const { fetchFn, istekler } = sahteFetch([
      new Response(null, { status: 404 }),
      jsonYanit({ archives: [] }),
    ])
    const oyunlar = await chessComOyunlariGetir(fetchFn, 'abc', [{ yil: 2026, ay: 12 }])
    expect(oyunlar).toEqual([])
    expect(istekler[1]?.url).toBe('https://api.chess.com/pub/player/abc/games/archives')
  })

  it('kullanıcı yoksa chess_com_kullanici_yok, 429 ise chess_com_limit, ağ hatasında chess_com_ag', async () => {
    const yok = sahteFetch([new Response(null, { status: 404 })])
    await expect(
      chessComOyunlariGetir(yok.fetchFn, 'abc', [{ yil: 2026, ay: 12 }]),
    ).rejects.toMatchObject({ kod: 'chess_com_kullanici_yok' })

    const limit = sahteFetch([new Response(null, { status: 429 })])
    await expect(
      chessComOyunlariGetir(limit.fetchFn, 'abc', [{ yil: 2026, ay: 12 }]),
    ).rejects.toMatchObject({ kod: 'chess_com_limit' })

    const ag = sahteFetch([new TypeError('fetch failed')])
    await expect(
      chessComOyunlariGetir(ag.fetchFn, 'abc', [{ yil: 2026, ay: 12 }]),
    ).rejects.toMatchObject({ kod: 'chess_com_ag' })
  })

  it('beklenmeyen gövde biçimini chess_com_govde olarak bildirir', async () => {
    const { fetchFn } = sahteFetch([jsonYanit({ baska: 1 })])
    await expect(
      chessComOyunlariGetir(fetchFn, 'abc', [{ yil: 2026, ay: 12 }]),
    ).rejects.toMatchObject({ kod: 'chess_com_govde' })
  })
})

describe('Hevy istemcisi', () => {
  const sayfa = (workouts: unknown[], page_count: number) =>
    jsonYanit({ page: 1, page_count, workouts })
  const PENCERE_BASI = Date.parse('2026-12-11T01:00:00Z')

  it('api-key ve User-Agent başlıklarıyla sayfalar; tüm sayfa pencereden eskiyse durur', async () => {
    const { fetchFn, istekler } = sahteFetch([
      sayfa(
        [
          { id: 'a', title: 'Push 1', start_time: '2026-12-13T10:00:00Z', exercises: [{ x: 1 }] },
          { id: 'b', title: 'Pull', start_time: '2026-12-11T10:00:00Z' },
        ],
        5,
      ),
      sayfa([{ id: 'c', title: 'Eski', start_time: '2026-11-01T10:00:00Z' }], 5),
    ])
    const sonuc = await hevyAntrenmanlariGetir(fetchFn, 'gizli-anahtar', PENCERE_BASI)
    expect(sonuc.tam).toBe(true)
    expect(sonuc.antrenmanlar.map((a) => a.id)).toEqual(['a', 'b', 'c'])
    expect(JSON.stringify(sonuc.antrenmanlar)).not.toContain('exercises')
    expect(istekler).toHaveLength(2)
    expect(istekler[0]?.url).toBe('https://api.hevyapp.com/v1/workouts?page=1&pageSize=10')
    expect(istekler[0]?.basliklar['api-key']).toBe('gizli-anahtar')
    expect(istekler[0]?.basliklar['user-agent']).toMatch(/^checkpaper-sync\//)
  })

  it('son sayfaya gelince tam=true ile biter', async () => {
    const { fetchFn, istekler } = sahteFetch([
      sayfa([{ id: 'a', title: 'x', start_time: '2026-12-13T10:00:00Z' }], 1),
    ])
    const sonuc = await hevyAntrenmanlariGetir(fetchFn, 'k', PENCERE_BASI)
    expect(sonuc.tam).toBe(true)
    expect(istekler).toHaveLength(1)
  })

  it('sayfa sınırına takılırsa tam=false döner', async () => {
    const { fetchFn, istekler } = sahteFetch([
      sayfa([{ id: 'a', title: 'x', start_time: '2026-12-13T10:00:00Z' }], 999),
    ])
    const sonuc = await hevyAntrenmanlariGetir(fetchFn, 'k', PENCERE_BASI)
    expect(sonuc.tam).toBe(false)
    expect(istekler).toHaveLength(HEVY_EN_COK_SAYFA)
  })

  it('ilk sayfa 404 hata, sonraki sayfa 404 tamamlanmış okumadır', async () => {
    const ilk = sahteFetch([new Response(null, { status: 404 })])
    await expect(hevyAntrenmanlariGetir(ilk.fetchFn, 'k', PENCERE_BASI)).rejects.toMatchObject({
      kod: 'hevy_http_404',
    })

    const sonra = sahteFetch([
      sayfa([{ id: 'a', title: 'x', start_time: '2026-12-13T10:00:00Z' }], 9),
      new Response(null, { status: 404 }),
    ])
    const sonuc = await hevyAntrenmanlariGetir(sonra.fetchFn, 'k', PENCERE_BASI)
    expect(sonuc).toMatchObject({ tam: true })
    expect(sonuc.antrenmanlar).toHaveLength(1)
  })

  it('401/403 hevy_yetki, 429 hevy_limit, ağ hatası hevy_ag kodlarını verir ve anahtarı sızdırmaz', async () => {
    for (const [durum, kod] of [
      [401, 'hevy_yetki'],
      [403, 'hevy_yetki'],
      [429, 'hevy_limit'],
      [500, 'hevy_http_500'],
    ] as const) {
      const { fetchFn } = sahteFetch([new Response(null, { status: durum })])
      const hata = await hevyAntrenmanlariGetir(fetchFn, 'COK-GIZLI', PENCERE_BASI).catch(
        (h: unknown) => h,
      )
      expect(hata).toBeInstanceOf(KaynakHatasi)
      expect((hata as KaynakHatasi).kod).toBe(kod)
      expect(String((hata as Error).message)).not.toContain('COK-GIZLI')
    }
    const ag = sahteFetch([new TypeError('fetch failed COK-GIZLI')])
    const hata = await hevyAntrenmanlariGetir(ag.fetchFn, 'COK-GIZLI', PENCERE_BASI).catch(
      (h: unknown) => h,
    )
    expect((hata as KaynakHatasi).kod).toBe('hevy_ag')
    expect((hata as Error).message).not.toContain('COK-GIZLI')
  })

  it('workouts dizisi olmayan gövdeyi hevy_govde olarak bildirir', async () => {
    const { fetchFn } = sahteFetch([jsonYanit({ workouts: 'yok' })])
    await expect(hevyAntrenmanlariGetir(fetchFn, 'k', PENCERE_BASI)).rejects.toMatchObject({
      kod: 'hevy_govde',
    })
  })
})
