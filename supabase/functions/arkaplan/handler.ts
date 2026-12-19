// `arkaplan` ucunun istek/yanit mantigi. Supabase ve Deno'ya bagimli degildir (yalnizca Web
// Request/Response API'si), bu yuzden Vitest ile de test edilir; Deno'da index.ts bunu sarar.
//
// Guvenlik:
//  - Yetki yalnizca `x-checkpaper-anahtar` basligindadir. Sorgu dizesi hic okunmaz.
//  - Gecersiz bicim, bilinmeyen, iptal edilmis ve kapsamsiz anahtar ayni 401 yanitini verir.
//  - Anahtarin kendisi asla loglanmaz; yalnizca 11 karakterlik oneki ve sonuc kodu.
//
// POST { "isaretler": [...] }: arkaplandan tikla-tik. Yalnizca 'isaret_yazma' kapsamli Lively anahtari
// yazabilir (checkpaper.android_isaret_yaz); gecerli bicimli ama yetkisiz anahtar 403 `kapsam_yok` alir.

import { GecersizVeriHatasi, isaretleriDogrula, type IsaretGirdisi } from '../cihaz/handler.ts'

export const ANAHTAR_BASLIGI = 'x-checkpaper-anahtar'
export const YANIT_SURUMU = 1

const ANAHTAR_DESENI = /^ck_[0-9a-f]{8}_[0-9a-f]{64}$/

const CORS_BASLIKLARI = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': `${ANAHTAR_BASLIGI}, content-type`,
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-max-age': '86400',
} as const

export interface ArkaplanBagimliliklari {
  /** `checkpaper.cihaz_okuma_verisi(anahtar)`: gecersizse `null`, sorun varsa hata firlatir. */
  okumaVerisi: (anahtar: string) => Promise<unknown>
  /**
   * `checkpaper.android_isaret_yaz(anahtar, isaretler)`: yetkisiz anahtar icin `null`, aksi halde
   * etkilenen satir sayisi. Veri hatasinda `GecersizVeriHatasi` firlatir.
   */
  isaretYaz?: (anahtar: string, isaretler: IsaretGirdisi[]) => Promise<number | null>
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

/** Tik istegi kucuktur (en fazla 20 satir); daha buyuk govde okunmaz. */
export const EN_FAZLA_ISARET_GOVDESI = 16 * 1024

async function isaretIstegiIsle(
  istek: Request,
  anahtar: string,
  bag: ArkaplanBagimliliklari,
  log: (mesaj: string) => void,
): Promise<Response> {
  const onek = anahtar.slice(0, 11)
  if (!bag.isaretYaz) return json(405, { hata: 'yontem_desteklenmiyor' }, { allow: 'GET, OPTIONS' })
  if (!(istek.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
    return json(415, { hata: 'json_bekleniyor' })
  }
  if (Number(istek.headers.get('content-length') ?? '0') > EN_FAZLA_ISARET_GOVDESI) {
    return json(413, { hata: 'govde_cok_buyuk' })
  }
  let metin: string
  try {
    metin = await istek.text()
  } catch {
    return json(400, { hata: 'gecersiz_govde' })
  }
  if (new TextEncoder().encode(metin).length > EN_FAZLA_ISARET_GOVDESI) {
    return json(413, { hata: 'govde_cok_buyuk' })
  }
  let govde: unknown
  try {
    govde = JSON.parse(metin)
  } catch {
    return json(400, { hata: 'gecersiz_govde', ayrinti: 'JSON okunamadi' })
  }
  if (typeof govde !== 'object' || govde === null || Array.isArray(govde)) {
    return json(400, { hata: 'gecersiz_govde', ayrinti: 'govde bir nesne olmali' })
  }
  const dogrulama = isaretleriDogrula((govde as Record<string, unknown>).isaretler)
  if (!dogrulama.tamam) {
    log(`400 ${onek} isaretler`)
    return json(400, { hata: 'gecersiz_govde', ayrinti: dogrulama.ayrinti })
  }
  if (dogrulama.deger.length === 0) {
    return json(400, { hata: 'gecersiz_govde', ayrinti: 'isaretler bos olamaz' })
  }

  let sonuc: number | null
  try {
    sonuc = await bag.isaretYaz(anahtar, dogrulama.deger)
  } catch (hata) {
    if (hata instanceof GecersizVeriHatasi) {
      log(`400 ${onek} veri`)
      return json(400, { hata: 'gecersiz_veri' })
    }
    log(`500 ${onek} isaret`)
    return json(500, { hata: 'sunucu' })
  }
  if (sonuc === null) {
    log(`403 ${onek} kapsam`)
    return json(403, { hata: 'kapsam_yok' })
  }
  log(`200 ${onek} isaret=${dogrulama.deger.length}`)
  return json(200, { surum: YANIT_SURUMU, isaret: sonuc })
}

export async function arkaplanIstegiIsle(
  istek: Request,
  bag: ArkaplanBagimliliklari,
): Promise<Response> {
  const log = bag.log ?? (() => undefined)

  if (istek.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_BASLIKLARI })
  }
  if (istek.method !== 'GET' && istek.method !== 'POST') {
    return json(405, { hata: 'yontem_desteklenmiyor' }, { allow: 'GET, POST, OPTIONS' })
  }

  const anahtar = istek.headers.get(ANAHTAR_BASLIGI)?.trim() ?? ''
  if (!ANAHTAR_DESENI.test(anahtar)) {
    log('401 gecersiz_bicim')
    return yetkisiz()
  }
  if (istek.method === 'POST') return isaretIstegiIsle(istek, anahtar, bag, log)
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
