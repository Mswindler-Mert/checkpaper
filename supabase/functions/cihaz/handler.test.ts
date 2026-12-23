import { describe, expect, it } from 'vitest'

import {
  EN_FAZLA_GOVDE_BAYT,
  EN_FAZLA_METRIK,
  EN_FAZLA_OTURUM,
  GecersizVeriHatasi,
  cihazIstegiIsle,
  type CihazBagimliliklari,
  type IsaretGirdisi,
  type MetrikGirdisi,
  type OturumGirdisi,
} from './handler.ts'

const GECERLI = `ck_0123abcd_${'a'.repeat(64)}`
const SIMDI = new Date('2026-12-14T12:00:00.000Z')

interface Cagrilar {
  oturum: Array<{ anahtar: string; oturumlar: OturumGirdisi[] }>
  metrik: Array<{ anahtar: string; satirlar: MetrikGirdisi[] }>
  isaret: Array<{ anahtar: string; isaretler: IsaretGirdisi[] }>
  loglar: string[]
}

function bagimliliklar(gecersiz: Partial<CihazBagimliliklari> = {}): {
  bag: CihazBagimliliklari
  cagrilar: Cagrilar
} {
  const cagrilar: Cagrilar = { oturum: [], metrik: [], isaret: [], loglar: [] }
  const bag: CihazBagimliliklari = {
    oturumYaz: (anahtar, oturumlar) => {
      cagrilar.oturum.push({ anahtar, oturumlar })
      return Promise.resolve(oturumlar.length)
    },
    metrikYaz: (anahtar, satirlar) => {
      cagrilar.metrik.push({ anahtar, satirlar })
      return Promise.resolve(satirlar.length)
    },
    isaretYaz: (anahtar, isaretler) => {
      cagrilar.isaret.push({ anahtar, isaretler })
      return Promise.resolve(isaretler.length)
    },
    simdi: () => SIMDI,
    log: (m) => cagrilar.loglar.push(m),
    ...gecersiz,
  }
  return { bag, cagrilar }
}

const oturum = (ek: Record<string, unknown> = {}) => ({
  id: 'a'.repeat(64),
  kategori: 'sosyal',
  uygulama: 'com.instagram.android',
  baslangic: '2026-12-14T10:00:00Z',
  bitis: '2026-12-14T10:05:30.250Z',
  ...ek,
})

// `baslik`: verilmezse gecerli anahtar; `null` ise baslik hic gonderilmez.
const istek = (govde: unknown, baslik: string | null = GECERLI, init: RequestInit = {}) =>
  new Request('https://x.test/functions/v1/cihaz', {
    method: 'POST',
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(baslik === null ? {} : { 'x-checkpaper-anahtar': baslik }),
    },
    body: typeof govde === 'string' ? govde : JSON.stringify(govde),
  })

describe('cihaz ucu', () => {
  it('yalnizca POST kabul eder', async () => {
    const { bag } = bagimliliklar()
    const yanit = await cihazIstegiIsle(
      new Request('https://x.test/functions/v1/cihaz', { method: 'GET' }),
      bag,
    )
    expect(yanit.status).toBe(405)
    expect(yanit.headers.get('allow')).toBe('POST')
  })

  it('basliksiz ve bicimi bozuk anahtari RPC cagirmadan tek tip 401 ile reddeder', async () => {
    const { bag, cagrilar } = bagimliliklar()
    for (const baslik of [null, '', 'ck_kisa', `ck_0123ABCD_${'a'.repeat(64)}`, `${GECERLI}x`]) {
      const yanit = await cihazIstegiIsle(istek({ surum: 1 }, baslik), bag)
      expect(yanit.status).toBe(401)
      expect(await yanit.json()).toEqual({ hata: 'yetkisiz' })
    }
    expect(cagrilar.oturum).toHaveLength(0)
  })

  it('RPC null donerse (bilinmeyen/iptal/kapsamsiz anahtar) 401 verir, bicimsizle ayni govde', async () => {
    const { bag } = bagimliliklar({ oturumYaz: () => Promise.resolve(null) })
    const yanit = await cihazIstegiIsle(istek({ surum: 1 }), bag)
    expect(yanit.status).toBe(401)
    expect(await yanit.json()).toEqual({ hata: 'yetkisiz' })
  })

  it('gecerli oturumlari normalize ederek iletir ve 200 doner', async () => {
    const { bag, cagrilar } = bagimliliklar()
    const yanit = await cihazIstegiIsle(
      istek({
        surum: 1,
        oturumlar: [oturum(), oturum({ id: 'b'.repeat(32), uygulama: null, kategori: 'diger' })],
      }),
      bag,
    )
    expect(yanit.status).toBe(200)
    expect(yanit.headers.get('cache-control')).toBe('no-store')
    expect(await yanit.json()).toEqual({
      surum: 1,
      sunucuZamani: '2026-12-14T12:00:00.000Z',
      oturum: 2,
      metrik: 0,
      isaret: 0,
    })
    expect(cagrilar.oturum[0]?.anahtar).toBe(GECERLI)
    expect(cagrilar.oturum[0]?.oturumlar[0]).toEqual({
      id: 'a'.repeat(64),
      kategori: 'sosyal',
      uygulama: 'com.instagram.android',
      baslangic: '2026-12-14T10:00:00.000Z',
      bitis: '2026-12-14T10:05:30.250Z',
    })
    expect(cagrilar.metrik).toHaveLength(0)
  })

  it('fazladan alanlari (pencere basligi gibi) RPC yuklerine tasimaz', async () => {
    const { bag, cagrilar } = bagimliliklar()
    await cihazIstegiIsle(
      istek({ surum: 1, oturumlar: [oturum({ pencereBasligi: 'gizli sekme', url: 'https://x' })] }),
      bag,
    )
    expect(Object.keys(cagrilar.oturum[0]?.oturumlar[0] ?? {}).sort()).toEqual([
      'baslangic',
      'bitis',
      'id',
      'kategori',
      'uygulama',
    ])
  })

  it("bos govde de anahtari dogrulamak icin oturum RPC'sini cagirir (heartbeat)", async () => {
    const { bag, cagrilar } = bagimliliklar()
    const yanit = await cihazIstegiIsle(istek({ surum: 1 }), bag)
    expect(yanit.status).toBe(200)
    expect(cagrilar.oturum).toHaveLength(1)
    expect(cagrilar.oturum[0]?.oturumlar).toEqual([])
  })

  it('metrikleri yazar; metrik kapsami yoksa 403 verir', async () => {
    const govde = { surum: 1, metrikler: [{ tarih: '2026-12-14', metrik: 'adim', deger: 7340 }] }
    const { bag, cagrilar } = bagimliliklar()
    const tamam = await cihazIstegiIsle(istek(govde), bag)
    expect(tamam.status).toBe(200)
    expect((await tamam.json()) as { metrik: number }).toMatchObject({ metrik: 1 })
    expect(cagrilar.metrik[0]?.satirlar).toEqual(govde.metrikler)

    const { bag: kapsamsiz } = bagimliliklar({ metrikYaz: () => Promise.resolve(null) })
    const yanit = await cihazIstegiIsle(istek(govde), kapsamsiz)
    expect(yanit.status).toBe(403)
    expect(await yanit.json()).toEqual({ hata: 'kapsam_yok' })
  })

  it('manuel isaretleri normalize ederek yazar; kapsam yoksa 403, bozuksa 400', async () => {
    const hedef = '0f0e0d0c-0000-4000-8000-000000000001'
    const govde = {
      surum: 1,
      isaretler: [
        { goal_id: hedef, tarih: '2026-12-14', deger: 1, not: ' Push ' },
        { goal_id: hedef, tarih: '2026-12-13', deger: null, fazlalik: 'x' },
      ],
    }
    const { bag, cagrilar } = bagimliliklar()
    const tamam = await cihazIstegiIsle(istek(govde), bag)
    expect(tamam.status).toBe(200)
    expect((await tamam.json()) as { isaret: number }).toMatchObject({ isaret: 2 })
    expect(cagrilar.isaret[0]?.isaretler).toEqual([
      { goal_id: hedef, tarih: '2026-12-14', deger: 1, not: 'Push' },
      { goal_id: hedef, tarih: '2026-12-13', deger: null, not: '' },
    ])

    const { bag: kapsamsiz } = bagimliliklar({ isaretYaz: () => Promise.resolve(null) })
    expect((await cihazIstegiIsle(istek(govde), kapsamsiz)).status).toBe(403)

    for (const kotu of [
      { goal_id: 'hedef', tarih: '2026-12-14', deger: 1 },
      { goal_id: hedef, tarih: '14.12.2026', deger: 1 },
      { goal_id: hedef, tarih: '2026-12-14', deger: -1 },
      { goal_id: hedef, tarih: '2026-12-14', deger: 1, not: 'x'.repeat(201) },
    ]) {
      const { bag: b, cagrilar: c } = bagimliliklar()
      const yanit = await cihazIstegiIsle(istek({ surum: 1, isaretler: [kotu] }), b)
      expect(yanit.status).toBe(400)
      expect(c.oturum).toHaveLength(0)
    }
    const fazla = Array.from({ length: 21 }, () => ({
      goal_id: hedef,
      tarih: '2026-12-14',
      deger: 1,
    }))
    expect((await cihazIstegiIsle(istek({ surum: 1, isaretler: fazla }), bag)).status).toBe(400)
  })

  it('bozuk govdeleri RPC cagirmadan 400 ile reddeder', async () => {
    const kotuler: unknown[] = [
      'json degil',
      '[]',
      { surum: 2 },
      { surum: 1, oturumlar: 'x' },
      { surum: 1, oturumlar: ['x'] },
      { surum: 1, oturumlar: [oturum({ id: 'Serbest Metin' })] },
      { surum: 1, oturumlar: [oturum({ kategori: 'oyun' })] },
      { surum: 1, oturumlar: [oturum({ uygulama: 'Com.Instagram' })] },
      { surum: 1, oturumlar: [oturum({ baslangic: '2026-12-14 10:00:00' })] },
      { surum: 1, oturumlar: [oturum({ baslangic: '2026-12-14T10:00:00+03:00' })] },
      { surum: 1, oturumlar: [oturum({ bitis: 5 })] },
      { surum: 1, metrikler: [{ tarih: '14.12.2026', metrik: 'adim', deger: 1 }] },
      { surum: 1, metrikler: [{ tarih: '2026-12-14', metrik: 'ADIM', deger: 1 }] },
      { surum: 1, metrikler: [{ tarih: '2026-12-14', metrik: 'adim', deger: -1 }] },
      { surum: 1, metrikler: [{ tarih: '2026-12-14', metrik: 'adim', deger: '5' }] },
      { surum: 1, metrikler: [{ tarih: '2026-13-45', metrik: 'adim', deger: 1 }] },
    ]
    const { bag, cagrilar } = bagimliliklar()
    for (const govde of kotuler) {
      const yanit = await cihazIstegiIsle(istek(govde), bag)
      if (yanit.status !== 400) throw new Error(`400 beklendi: ${JSON.stringify(govde)}`)
      expect(((await yanit.json()) as { hata: string }).hata).toBe('gecersiz_veri')
    }
    expect(cagrilar.oturum).toHaveLength(0)
  })

  it('oturum ve metrik sayisini sinirlar', async () => {
    const { bag } = bagimliliklar()
    const cokOturum = Array.from({ length: EN_FAZLA_OTURUM + 1 }, () => oturum())
    expect((await cihazIstegiIsle(istek({ surum: 1, oturumlar: cokOturum }), bag)).status).toBe(400)

    const tamSinir = Array.from({ length: EN_FAZLA_OTURUM }, () => oturum())
    expect((await cihazIstegiIsle(istek({ surum: 1, oturumlar: tamSinir }), bag)).status).toBe(200)

    const cokMetrik = Array.from({ length: EN_FAZLA_METRIK + 1 }, () => ({
      tarih: '2026-12-14',
      metrik: 'adim',
      deger: 1,
    }))
    expect((await cihazIstegiIsle(istek({ surum: 1, metrikler: cokMetrik }), bag)).status).toBe(400)
  })

  it('cok buyuk govdeyi 413 ile reddeder', async () => {
    const { bag, cagrilar } = bagimliliklar()
    const buyuk = JSON.stringify({ surum: 1, dolgu: 'x'.repeat(EN_FAZLA_GOVDE_BAYT) })
    const yanit = await cihazIstegiIsle(istek(buyuk), bag)
    expect(yanit.status).toBe(413)
    expect(cagrilar.oturum).toHaveLength(0)
  })

  it('veri/kisit hatasini 400, diger hatalari 500 yapar ve anahtari loglamaz', async () => {
    const { bag, cagrilar } = bagimliliklar({
      oturumYaz: () =>
        Promise.reject(new GecersizVeriHatasi('Oturum bitis zamani gelecekte olamaz')),
    })
    const veriHatasi = await cihazIstegiIsle(istek({ surum: 1, oturumlar: [oturum()] }), bag)
    expect(veriHatasi.status).toBe(400)
    expect(await veriHatasi.json()).toEqual({
      hata: 'gecersiz_veri',
      ayrinti: 'Oturum bitis zamani gelecekte olamaz',
    })

    const { bag: bozuk, cagrilar: bozukCagrilar } = bagimliliklar({
      oturumYaz: () => Promise.reject(new Error('baglanti koptu: gizli ayrinti')),
    })
    const sunucu = await cihazIstegiIsle(istek({ surum: 1 }), bozuk)
    expect(sunucu.status).toBe(500)
    expect(await sunucu.json()).toEqual({ hata: 'sunucu' })

    const tumLoglar = [...cagrilar.loglar, ...bozukCagrilar.loglar].join('\n')
    expect(tumLoglar).not.toContain(GECERLI)
    expect(tumLoglar).not.toContain('a'.repeat(64))
    expect(tumLoglar).not.toContain('gizli ayrinti')
    expect(tumLoglar).toContain('ck_0123abcd')
  })
})
