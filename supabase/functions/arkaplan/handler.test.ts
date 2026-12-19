import { describe, expect, it } from 'vitest'

import { arkaplanIstegiIsle, type ArkaplanBagimliliklari } from './handler.ts'

const GECERLI = `ck_0123abcd_${'a'.repeat(64)}`
const SIMDI = new Date('2026-12-12T12:00:00.000Z')

function bagimliliklar(
  okuma: ArkaplanBagimliliklari['okumaVerisi'],
  loglar: string[] = [],
): ArkaplanBagimliliklari {
  return { okumaVerisi: okuma, simdi: () => SIMDI, log: (m) => loglar.push(m) }
}

const istek = (
  baslik?: string,
  init: RequestInit = {},
  url = 'https://x.test/functions/v1/arkaplan',
) =>
  new Request(url, {
    method: 'GET',
    ...init,
    headers: baslik === undefined ? {} : { 'x-checkpaper-anahtar': baslik },
  })

describe('arkaplan ucu', () => {
  it('CORS on istegine 204 ve izin basliklariyla yanit verir (Origin: null icin *)', async () => {
    const yanit = await arkaplanIstegiIsle(
      new Request('https://x.test/functions/v1/arkaplan', { method: 'OPTIONS' }),
      bagimliliklar(() => Promise.reject(new Error('cagrilmamali'))),
    )
    expect(yanit.status).toBe(204)
    expect(yanit.headers.get('access-control-allow-origin')).toBe('*')
    expect(yanit.headers.get('access-control-allow-headers')).toBe(
      'x-checkpaper-anahtar, content-type',
    )
    expect(yanit.headers.get('access-control-allow-methods')).toContain('POST')
    expect(yanit.headers.get('access-control-allow-methods')).toContain('GET')
  })

  it('basliksiz ve bicimi bozuk anahtarlari RPC cagirmadan tek tip 401 ile reddeder', async () => {
    let cagri = 0
    const bag = bagimliliklar(() => {
      cagri += 1
      return Promise.resolve(null)
    })
    for (const baslik of [
      undefined,
      '',
      'ck_kisa',
      `ck_0123ABCD_${'a'.repeat(64)}`,
      `${GECERLI}x`,
    ]) {
      const yanit = await arkaplanIstegiIsle(istek(baslik), bag)
      expect(yanit.status).toBe(401)
      expect(await yanit.json()).toEqual({ hata: 'yetkisiz' })
    }
    expect(cagri).toBe(0)
  })

  it('iptal/bilinmeyen/kapsamsiz anahtar (RPC null) ile bicimsiz anahtar ayni govdeyi dondurur', async () => {
    const bicimsiz = await arkaplanIstegiIsle(
      istek('x'),
      bagimliliklar(() => Promise.resolve(null)),
    )
    const bilinmeyen = await arkaplanIstegiIsle(
      istek(GECERLI),
      bagimliliklar(() => Promise.resolve(null)),
    )
    expect(bilinmeyen.status).toBe(401)
    expect(await bilinmeyen.text()).toBe(await bicimsiz.text())
  })

  it('gecerli anahtarda 200, surum, sunucu zamani ve no-store ile ham veriyi (M2 sessions dahil) dondurur', async () => {
    const veri = {
      goals: [],
      sessions: [
        {
          kategori: 'ders',
          uygulama: null,
          baslangic: '2026-12-12T10:00:00Z',
          bitis: '2026-12-12T11:00:00Z',
        },
      ],
    }
    const yanit = await arkaplanIstegiIsle(
      istek(GECERLI),
      bagimliliklar((anahtar) => {
        expect(anahtar).toBe(GECERLI)
        return Promise.resolve(veri)
      }),
    )
    expect(yanit.status).toBe(200)
    expect(yanit.headers.get('cache-control')).toBe('no-store')
    expect(yanit.headers.get('access-control-allow-origin')).toBe('*')
    expect(await yanit.json()).toEqual({ surum: 1, sunucuZamani: SIMDI.toISOString(), veri })
  })

  it('anahtari sorgu dizesinden kabul etmez', async () => {
    const yanit = await arkaplanIstegiIsle(
      istek(undefined, {}, `https://x.test/functions/v1/arkaplan?anahtar=${GECERLI}`),
      bagimliliklar(() => Promise.resolve({ goals: [] })),
    )
    expect(yanit.status).toBe(401)
  })

  it('isaret bagimliligi yoksa POST 405 ile reddedilir', async () => {
    const yanit = await arkaplanIstegiIsle(
      new Request('https://x.test/functions/v1/arkaplan', {
        method: 'POST',
        headers: { 'x-checkpaper-anahtar': GECERLI },
      }),
      bagimliliklar(() => Promise.resolve({})),
    )
    expect(yanit.status).toBe(405)
  })

  it('RPC hatasinda 500 doner ve anahtar loga yazilmaz (yalnizca onek)', async () => {
    const loglar: string[] = []
    const yanit = await arkaplanIstegiIsle(
      istek(GECERLI),
      bagimliliklar(() => Promise.reject(new Error('db')), loglar),
    )
    expect(yanit.status).toBe(500)
    expect(await yanit.json()).toEqual({ hata: 'sunucu' })
    expect(loglar).toEqual(['500 ck_0123abcd'])
    expect(loglar.join(' ')).not.toContain('a'.repeat(64))
  })

  describe('POST isaretler (tikla-tik)', () => {
    const GOAL = '11111111-1111-4111-8111-111111111111'
    const postIstegi = (govde: unknown, basliklar: Record<string, string> = {}) =>
      new Request('https://x.test/functions/v1/arkaplan', {
        method: 'POST',
        headers: {
          'x-checkpaper-anahtar': GECERLI,
          'content-type': 'application/json',
          ...basliklar,
        },
        body: typeof govde === 'string' ? govde : JSON.stringify(govde),
      })
    const bagIsaret = (
      isaretYaz: NonNullable<ArkaplanBagimliliklari['isaretYaz']>,
      loglar: string[] = [],
    ): ArkaplanBagimliliklari => ({
      ...bagimliliklar(() => Promise.reject(new Error('okuma cagrilmamali')), loglar),
      isaretYaz,
    })

    it('gecerli isareti yazar ve etkilenen satir sayisini doner', async () => {
      const gelen: unknown[] = []
      const yanit = await arkaplanIstegiIsle(
        postIstegi({ isaretler: [{ goal_id: GOAL, tarih: '2026-12-19', deger: 1, not: 'Push' }] }),
        bagIsaret((anahtar, isaretler) => {
          gelen.push(anahtar, isaretler)
          return Promise.resolve(1)
        }),
      )
      expect(yanit.status).toBe(200)
      expect(await yanit.json()).toEqual({ surum: 1, isaret: 1 })
      expect(gelen).toEqual([
        GECERLI,
        [{ goal_id: GOAL, tarih: '2026-12-19', deger: 1, not: 'Push' }],
      ])
    })

    it('kapsamsiz (eski salt okunur) anahtar 403 kapsam_yok alir', async () => {
      const yanit = await arkaplanIstegiIsle(
        postIstegi({ isaretler: [{ goal_id: GOAL, tarih: '2026-12-19', deger: null }] }),
        bagIsaret(() => Promise.resolve(null)),
      )
      expect(yanit.status).toBe(403)
      expect(await yanit.json()).toEqual({ hata: 'kapsam_yok' })
    })

    it('bozuk anahtari RPC cagirmadan 401 ile reddeder', async () => {
      const yanit = await arkaplanIstegiIsle(
        postIstegi({ isaretler: [] }, { 'x-checkpaper-anahtar': 'bozuk' }),
        bagIsaret(() => Promise.reject(new Error('cagrilmamali'))),
      )
      expect(yanit.status).toBe(401)
    })

    it('bos, bozuk ve JSON olmayan govdeleri RPC cagirmadan reddeder', async () => {
      const bag = bagIsaret(() => Promise.reject(new Error('cagrilmamali')))
      expect((await arkaplanIstegiIsle(postIstegi({ isaretler: [] }), bag)).status).toBe(400)
      expect((await arkaplanIstegiIsle(postIstegi('{'), bag)).status).toBe(400)
      expect(
        (
          await arkaplanIstegiIsle(
            postIstegi({ isaretler: [{ goal_id: 'x', tarih: '2026-12-19', deger: 1 }] }),
            bag,
          )
        ).status,
      ).toBe(400)
      expect(
        (
          await arkaplanIstegiIsle(
            postIstegi({ isaretler: [] }, { 'content-type': 'text/plain' }),
            bag,
          )
        ).status,
      ).toBe(415)
    })

    it('veri hatasi 400, diger RPC hatasi 500 olur', async () => {
      const { GecersizVeriHatasi } = await import('../cihaz/handler.ts')
      const govde = { isaretler: [{ goal_id: GOAL, tarih: '2026-12-19', deger: 1 }] }
      const veri = await arkaplanIstegiIsle(
        postIstegi(govde),
        bagIsaret(() => Promise.reject(new GecersizVeriHatasi('23503'))),
      )
      expect(veri.status).toBe(400)
      const sunucu = await arkaplanIstegiIsle(
        postIstegi(govde),
        bagIsaret(() => Promise.reject(new Error('db'))),
      )
      expect(sunucu.status).toBe(500)
    })
  })
})
