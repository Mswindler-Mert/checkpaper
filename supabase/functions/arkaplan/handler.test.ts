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
    expect(yanit.headers.get('access-control-allow-headers')).toBe('x-checkpaper-anahtar')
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

  it('GET disi yontemleri 405 ile reddeder', async () => {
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
})
