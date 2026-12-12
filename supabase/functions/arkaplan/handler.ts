// `arkaplan` ucunun istek/yanit mantigi. Supabase ve Deno'ya bagimli degildir (yalnizca Web
// Request/Response API'si), bu yuzden Vitest ile de test edilir; Deno'da index.ts bunu sarar.
//
// Guvenlik:
//  - Yetki yalnizca `x-checkpaper-anahtar` basligindadir. Sorgu dizesi hic okunmaz.
//  - Gecersiz bicim, bilinmeyen, iptal edilmis ve kapsamsiz anahtar ayni 401 yanitini verir.
//  - Anahtarin kendisi asla loglanmaz; yalnizca 11 karakterlik oneki ve sonuc kodu.

export const ANAHTAR_BASLIGI = 'x-checkpaper-anahtar'
export const YANIT_SURUMU = 1

const ANAHTAR_DESENI = /^ck_[0-9a-f]{8}_[0-9a-f]{64}$/

const CORS_BASLIKLARI = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': ANAHTAR_BASLIGI,
  'access-control-allow-methods': 'GET, OPTIONS',
  'access-control-max-age': '86400',
} as const

export interface ArkaplanBagimliliklari {
  /** `checkpaper.cihaz_okuma_verisi(anahtar)`: gecersizse `null`, sorun varsa hata firlatir. */
  okumaVerisi: (anahtar: string) => Promise<unknown>
  simdi: () => Date
  log?: (mesaj: string) => void
}

function json(durum: number, govde: unknown, ekBasliklar: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(govde), {
    status: durum,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...CORS_BASLIKLARI,
      ...ekBasliklar,
    },
  })
}

const yetkisiz = () => json(401, { hata: 'yetkisiz' })

export async function arkaplanIstegiIsle(
  istek: Request,
  bag: ArkaplanBagimliliklari,
): Promise<Response> {
  const log = bag.log ?? (() => undefined)

  if (istek.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_BASLIKLARI })
  }
  if (istek.method !== 'GET') {
    return json(405, { hata: 'yontem_desteklenmiyor' }, { allow: 'GET, OPTIONS' })
  }

  const anahtar = istek.headers.get(ANAHTAR_BASLIGI)?.trim() ?? ''
  if (!ANAHTAR_DESENI.test(anahtar)) {
    log('401 gecersiz_bicim')
    return yetkisiz()
  }
  const onek = anahtar.slice(0, 11)

  let veri: unknown
  try {
    veri = await bag.okumaVerisi(anahtar)
  } catch {
    log(`500 ${onek}`)
    return json(500, { hata: 'sunucu' })
  }

  if (veri === null || veri === undefined) {
    log(`401 ${onek}`)
    return yetkisiz()
  }

  log(`200 ${onek}`)
  return json(200, { surum: YANIT_SURUMU, sunucuZamani: bag.simdi().toISOString(), veri })
}
