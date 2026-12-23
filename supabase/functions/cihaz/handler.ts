// `cihaz` ucunun istek/yanit mantigi: Android yardimcinin oturum ve metrik gonderimi. Supabase ve Deno'ya
// bagimli degildir (yalnizca Web Request/Response API'si), bu yuzden Vitest ile de test edilir;
// Deno'da index.ts bunu sarar.
//
// Sozlesme (surum 1): POST, `x-checkpaper-anahtar: ck_...` basligi, JSON govde
//   { "surum": 1,
//     "oturumlar": [{ "id", "kategori", "uygulama" | null, "baslangic", "bitis" }],   (en fazla 200)
//     "metrikler": [{ "tarih", "metrik", "deger" }],                                  (en fazla 100)
//     "isaretler": [{ "goal_id", "tarih", "deger" | null, "not"? }] }                  (en fazla 20)
//   `isaretler` manuel tiktir (deger null = o gunun isaretini sil); `metrik_yazma` kapsamiyla yazilir.
//
// Guvenlik:
//  - Yetki yalnizca `x-checkpaper-anahtar` basligindadir. Sorgu dizesi hic okunmaz.
//  - Gecersiz bicim, bilinmeyen, iptal edilmis ve kapsamsiz anahtar ayni 401 yanitini verir.
//  - Anahtarin kendisi asla loglanmaz; yalnizca 11 karakterlik oneki ve sonuc kodu.
//  - Govde sinirlidir (64 KiB). Pencere basligi/URL gibi serbest alan kabul edilmez: yalnizca
//    belirli alanlar, bicimi sinirli degerlerle alinir ve yeniden kurularak RPC'ye iletilir.

export const ANAHTAR_BASLIGI = 'x-checkpaper-anahtar'
export const ISTEK_SURUMU = 1
export const YANIT_SURUMU = 1
export const EN_FAZLA_GOVDE_BAYT = 64 * 1024
export const EN_FAZLA_OTURUM = 200
export const EN_FAZLA_METRIK = 100
export const EN_FAZLA_ISARET = 20

const ANAHTAR_DESENI = /^ck_[0-9a-f]{8}_[0-9a-f]{64}$/
const OTURUM_KIMLIGI_DESENI =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32,64})$/
const UYGULAMA_DESENI = /^[a-z0-9._-]{1,100}$/
const METRIK_DESENI = /^[a-z0-9_:.]{1,60}$/
const TARIH_DESENI = /^\d{4}-\d{2}-\d{2}$/
const UUID_DESENI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const ISO_ZAMAN_DESENI = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?Z$/
const KATEGORILER: ReadonlySet<string> = new Set(['ders', 'satranc', 'sosyal', 'diger'])

export interface OturumGirdisi {
  id: string
  kategori: string
  uygulama: string | null
  baslangic: string
  bitis: string
}

export interface MetrikGirdisi {
  tarih: string
  metrik: string
  deger: number
}

export interface IsaretGirdisi {
  goal_id: string
  tarih: string
  /** `null`: o gunun isaretini sil. */
  deger: number | null
  not: string
}

/** RPC veri/kisit hatasi (SQLSTATE 22xxx / 23xxx): istemci hatasi, 400 olarak doner. */
export class GecersizVeriHatasi extends Error {
  constructor(mesaj: string) {
    super(mesaj)
    this.name = 'GecersizVeriHatasi'
  }
}

export interface CihazBagimliliklari {
  /**
   * `checkpaper.android_oturum_yaz`: gecersiz/kapsamsiz anahtar icin `null`, aksi halde yazilan satir
   * sayisi. Veri hatasinda `GecersizVeriHatasi`, diger sorunlarda herhangi bir hata firlatir.
   */
  oturumYaz: (anahtar: string, oturumlar: OturumGirdisi[]) => Promise<number | null>
  /** `checkpaper.android_metrik_yaz`: ayni sozlesme. */
  metrikYaz: (anahtar: string, satirlar: MetrikGirdisi[]) => Promise<number | null>
  /** `checkpaper.android_isaret_yaz`: ayni sozlesme (manuel tik). */
  isaretYaz: (anahtar: string, isaretler: IsaretGirdisi[]) => Promise<number | null>
  simdi: () => Date
  log?: (mesaj: string) => void
}

function json(durum: number, govde: unknown, ekBasliklar: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(govde), {
    status: durum,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...ekBasliklar,
    },
  })
}

const yetkisiz = () => json(401, { hata: 'yetkisiz' })
const gecersiz = (ayrinti: string) => json(400, { hata: 'gecersiz_veri', ayrinti })

type Dogrulama<T> = { tamam: true; deger: T } | { tamam: false; ayrinti: string }

function nesneMi(deger: unknown): deger is Record<string, unknown> {
  return typeof deger === 'object' && deger !== null && !Array.isArray(deger)
}

function zamanNormallestir(deger: unknown): string | null {
  if (typeof deger !== 'string' || !ISO_ZAMAN_DESENI.test(deger)) return null
  const ms = Date.parse(deger)
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null
}

function oturumlariDogrula(ham: unknown): Dogrulama<OturumGirdisi[]> {
  if (ham === undefined) return { tamam: true, deger: [] }
  if (!Array.isArray(ham)) return { tamam: false, ayrinti: 'oturumlar bir dizi olmali' }
  if (ham.length > EN_FAZLA_OTURUM) {
    return { tamam: false, ayrinti: `en fazla ${EN_FAZLA_OTURUM} oturum gonderilebilir` }
  }

  const cikti: OturumGirdisi[] = []
  for (const [i, satir] of ham.entries()) {
    if (!nesneMi(satir)) return { tamam: false, ayrinti: `oturumlar[${i}] nesne olmali` }
    const { id, kategori, uygulama } = satir
    if (typeof id !== 'string' || !OTURUM_KIMLIGI_DESENI.test(id)) {
      return { tamam: false, ayrinti: `oturumlar[${i}].id gecersiz` }
    }
    if (typeof kategori !== 'string' || !KATEGORILER.has(kategori)) {
      return { tamam: false, ayrinti: `oturumlar[${i}].kategori gecersiz` }
    }
    if (
      uygulama !== null &&
      uygulama !== undefined &&
      (typeof uygulama !== 'string' || !UYGULAMA_DESENI.test(uygulama))
    ) {
      return { tamam: false, ayrinti: `oturumlar[${i}].uygulama gecersiz` }
    }
    const baslangic = zamanNormallestir(satir.baslangic)
    const bitis = zamanNormallestir(satir.bitis)
    if (baslangic === null || bitis === null) {
      return { tamam: false, ayrinti: `oturumlar[${i}] zamani UTC ISO-8601 olmali` }
    }
    cikti.push({ id, kategori, uygulama: uygulama ?? null, baslangic, bitis })
  }
  return { tamam: true, deger: cikti }
}

function metrikleriDogrula(ham: unknown): Dogrulama<MetrikGirdisi[]> {
  if (ham === undefined) return { tamam: true, deger: [] }
  if (!Array.isArray(ham)) return { tamam: false, ayrinti: 'metrikler bir dizi olmali' }
  if (ham.length > EN_FAZLA_METRIK) {
    return { tamam: false, ayrinti: `en fazla ${EN_FAZLA_METRIK} metrik satiri gonderilebilir` }
  }

  const cikti: MetrikGirdisi[] = []
  for (const [i, satir] of ham.entries()) {
    if (!nesneMi(satir)) return { tamam: false, ayrinti: `metrikler[${i}] nesne olmali` }
    const { tarih, metrik, deger } = satir
    if (
      typeof tarih !== 'string' ||
      !TARIH_DESENI.test(tarih) ||
      !Number.isFinite(Date.parse(tarih))
    ) {
      return { tamam: false, ayrinti: `metrikler[${i}].tarih YYYY-AA-GG olmali` }
    }
    if (typeof metrik !== 'string' || !METRIK_DESENI.test(metrik)) {
      return { tamam: false, ayrinti: `metrikler[${i}].metrik gecersiz` }
    }
    if (typeof deger !== 'number' || !Number.isFinite(deger) || deger < 0) {
      return { tamam: false, ayrinti: `metrikler[${i}].deger negatif olmayan sayi olmali` }
    }
    cikti.push({ tarih, metrik, deger })
  }
  return { tamam: true, deger: cikti }
}

export function isaretleriDogrula(ham: unknown): Dogrulama<IsaretGirdisi[]> {
  if (ham === undefined) return { tamam: true, deger: [] }
  if (!Array.isArray(ham)) return { tamam: false, ayrinti: 'isaretler bir dizi olmali' }
  if (ham.length > EN_FAZLA_ISARET) {
    return { tamam: false, ayrinti: `en fazla ${EN_FAZLA_ISARET} isaret gonderilebilir` }
  }

  const cikti: IsaretGirdisi[] = []
  for (const [i, satir] of ham.entries()) {
    if (!nesneMi(satir)) return { tamam: false, ayrinti: `isaretler[${i}] nesne olmali` }
    const { goal_id, tarih, deger, not } = satir
    if (typeof goal_id !== 'string' || !UUID_DESENI.test(goal_id)) {
      return { tamam: false, ayrinti: `isaretler[${i}].goal_id gecersiz` }
    }
    if (
      typeof tarih !== 'string' ||
      !TARIH_DESENI.test(tarih) ||
      !Number.isFinite(Date.parse(tarih))
    ) {
      return { tamam: false, ayrinti: `isaretler[${i}].tarih YYYY-AA-GG olmali` }
    }
    if (deger !== null && (typeof deger !== 'number' || !Number.isFinite(deger) || deger < 0)) {
      return {
        tamam: false,
        ayrinti: `isaretler[${i}].deger negatif olmayan sayi ya da null olmali`,
      }
    }
    if (not !== undefined && (typeof not !== 'string' || not.length > 200)) {
      return { tamam: false, ayrinti: `isaretler[${i}].not en fazla 200 karakter olmali` }
    }
    cikti.push({ goal_id, tarih, deger, not: (not ?? '').trim() })
  }
  return { tamam: true, deger: cikti }
}

export async function cihazIstegiIsle(istek: Request, bag: CihazBagimliliklari): Promise<Response> {
  const log = bag.log ?? (() => undefined)

  if (istek.method !== 'POST') {
    return json(405, { hata: 'yontem_desteklenmiyor' }, { allow: 'POST' })
  }

  const anahtar = istek.headers.get(ANAHTAR_BASLIGI)?.trim() ?? ''
  if (!ANAHTAR_DESENI.test(anahtar)) {
    log('401 gecersiz_bicim')
    return yetkisiz()
  }
  const onek = anahtar.slice(0, 11)

  const bildirilen = Number(istek.headers.get('content-length') ?? '0')
  if (Number.isFinite(bildirilen) && bildirilen > EN_FAZLA_GOVDE_BAYT) {
    log(`413 ${onek}`)
    return json(413, { hata: 'govde_cok_buyuk' })
  }

  let metin: string
  try {
    metin = await istek.text()
  } catch {
    log(`400 ${onek} govde_okunamadi`)
    return gecersiz('govde okunamadi')
  }
  if (new TextEncoder().encode(metin).length > EN_FAZLA_GOVDE_BAYT) {
    log(`413 ${onek}`)
    return json(413, { hata: 'govde_cok_buyuk' })
  }

  let govde: unknown
  try {
    govde = JSON.parse(metin)
  } catch {
    log(`400 ${onek} json`)
    return gecersiz('govde gecerli JSON degil')
  }
  if (!nesneMi(govde) || govde.surum !== ISTEK_SURUMU) {
    log(`400 ${onek} surum`)
    return gecersiz(`surum ${ISTEK_SURUMU} olmali`)
  }

  const oturumlar = oturumlariDogrula(govde.oturumlar)
  if (!oturumlar.tamam) {
    log(`400 ${onek} oturumlar`)
    return gecersiz(oturumlar.ayrinti)
  }
  const metrikler = metrikleriDogrula(govde.metrikler)
  if (!metrikler.tamam) {
    log(`400 ${onek} metrikler`)
    return gecersiz(metrikler.ayrinti)
  }
  const isaretler = isaretleriDogrula(govde.isaretler)
  if (!isaretler.tamam) {
    log(`400 ${onek} isaretler`)
    return gecersiz(isaretler.ayrinti)
  }

  try {
    // Oturum cagrisi bos olsa da yapilir: anahtari dogrular ve son_gorulme'yi gunceller.
    const yazilanOturum = await bag.oturumYaz(anahtar, oturumlar.deger)
    if (yazilanOturum === null) {
      log(`401 ${onek}`)
      return yetkisiz()
    }

    let yazilanMetrik = 0
    if (metrikler.deger.length > 0) {
      const sonuc = await bag.metrikYaz(anahtar, metrikler.deger)
      if (sonuc === null) {
        // Anahtar gecerli (oturum kapsami var) ama metrik_yazma kapsami yok.
        log(`403 ${onek} kapsam`)
        return json(403, { hata: 'kapsam_yok' })
      }
      yazilanMetrik = sonuc
    }

    let yazilanIsaret = 0
    if (isaretler.deger.length > 0) {
      const sonuc = await bag.isaretYaz(anahtar, isaretler.deger)
      if (sonuc === null) {
        log(`403 ${onek} kapsam`)
        return json(403, { hata: 'kapsam_yok' })
      }
      yazilanIsaret = sonuc
    }

    log(
      `200 ${onek} oturum=${oturumlar.deger.length} metrik=${metrikler.deger.length} isaret=${isaretler.deger.length}`,
    )
    return json(200, {
      surum: YANIT_SURUMU,
      sunucuZamani: bag.simdi().toISOString(),
      oturum: yazilanOturum,
      metrik: yazilanMetrik,
      isaret: yazilanIsaret,
    })
  } catch (hata) {
    if (hata instanceof GecersizVeriHatasi) {
      log(`400 ${onek} veri`)
      return gecersiz(hata.message.slice(0, 160))
    }
    log(`500 ${onek}`)
    return json(500, { hata: 'sunucu' })
  }
}
