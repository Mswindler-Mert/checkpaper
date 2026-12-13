// `cekici` ucunun istek/yanit ve esitleme mantigi. Supabase ve Deno'ya bagimli degildir (yalnizca Web
// Request/Response ve crypto.subtle), bu yuzden Vitest ile de test edilir; Deno'da index.ts bunu sarar.
//
// Guvenlik:
//  - Cagri yalnizca pg_cron'dan gelir: `x-checkpaper-cron` basligi CEKICI_CRON_SECRET ile sabit sureli
//    karsilastirilir. Sir tanimli degilse hicbir sey islenmez (503).
//  - Hevy: yalnizca sunucuda HEVY_API_KEY ve HEVY_USER_ID tanimliysa ve yalnizca user_id === HEVY_USER_ID
//    olan kullanici icin cagrilir (paylasilan projede baska hesap hevy_etkin acsa bile veri cekilemez).
//  - Bir kaynagin hatasi yazimi atlatir (mevcut veri silinmez) ve diger kaynak/kullanicilari durdurmaz.
//  - Yanitta ve loglarda sir, kullanici adi veya kullanici kimligi yoktur; yalnizca sayilar ve hata kodlari.
import {
  CHESS_COM_KAYNAGI,
  CHESS_COM_METRIKLERI,
  HEVY_KAYNAGI,
  HEVY_METRIKLERI,
  SENKRON_EN_COK_GUN,
  SENKRON_VARSAYILAN_GUN,
  chessComAyAnahtarlari,
  chessComGunlukSatirlari,
  hevyGunlukSatirlari,
  senkronPenceresi,
  type ChessComAyi,
  type ChessComOyunu,
  type HevyAntrenmani,
  type SenkronSatiri,
} from '../../../packages/core/src/index.ts'

export const CRON_BASLIGI = 'x-checkpaper-cron'
export const YANIT_SURUMU = 1
/** Bir calistirmada islenecek en fazla kullanici (harici API'leri yormamak icin). */
export const EN_COK_KULLANICI = 50
const EN_AZ_GIZLI_UZUNLUK = 16
const EN_COK_GOVDE_BAYT = 1024
const UUID_DESENI = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface KullaniciAyari {
  userId: string
  gunBaslangici: string
  saatDilimi: string
  chessComKullanici: string | null
  hevyEtkin: boolean
}

export interface EsitleGirdisi {
  userId: string
  kaynak: typeof CHESS_COM_KAYNAGI | typeof HEVY_KAYNAGI
  metrikler: readonly string[]
  ilk: string
  son: string
  satirlar: readonly SenkronSatiri[]
  eksikleriSil: boolean
}

export interface CekiciBagimliliklari {
  /** CEKICI_CRON_SECRET; tanimsiz veya kisaysa istek 503 ile reddedilir. */
  cronGizli: string | undefined
  /** HEVY_USER_ID; Hevy kapaliysa (anahtar veya kullanici kimligi eksik) `null`. */
  hevyKullaniciId: string | null
  kullanicilar: () => Promise<readonly KullaniciAyari[]>
  chessComOyunlari: (kullanici: string, aylar: readonly ChessComAyi[]) => Promise<ChessComOyunu[]>
  hevyAntrenmanlari: (
    pencereBaslangicMs: number,
  ) => Promise<{ antrenmanlar: HevyAntrenmani[]; tam: boolean }>
  esitle: (girdi: EsitleGirdisi) => Promise<number>
  simdi: () => Date
  log?: (mesaj: string) => void
}

export interface KaynakSonucu {
  /** Esitlenen kullanici sayisi. */
  tamam: number
  /** Hatayla atlanan kullanici sayisi. */
  hata: number
  /** Hata kodlari (kullanici verisi icermez). */
  hataKodlari: string[]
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

async function ozet(metin: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(metin)))
}

/** Uzunluktan bagimsiz, sabit sureli karsilastirma (ikisinin de SHA-256 ozeti uzerinden). */
export async function gizliEsitMi(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([ozet(a), ozet(b)])
  let fark = 0
  for (let i = 0; i < x.length; i += 1) fark |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return fark === 0
}

function hataKodu(hata: unknown): string {
  if (hata instanceof Error && 'kod' in hata && typeof hata.kod === 'string') return hata.kod
  return 'beklenmeyen'
}

function bosSonuc(): KaynakSonucu {
  return { tamam: 0, hata: 0, hataKodlari: [] }
}

function hataKaydet(sonuc: KaynakSonucu, kod: string): void {
  sonuc.hata += 1
  if (!sonuc.hataKodlari.includes(kod)) sonuc.hataKodlari.push(kod)
}

type GovdeSonucu = { tamam: true; geriGun: number } | { tamam: false; yanit: Response }

async function govdeOku(istek: Request): Promise<GovdeSonucu> {
  const metin = await istek.text()
  if (new TextEncoder().encode(metin).length > EN_COK_GOVDE_BAYT) {
    return { tamam: false, yanit: json(413, { hata: 'govde_cok_buyuk' }) }
  }
  if (metin.trim() === '') return { tamam: true, geriGun: SENKRON_VARSAYILAN_GUN }

  let ham: unknown
  try {
    ham = JSON.parse(metin)
  } catch {
    return { tamam: false, yanit: json(400, { hata: 'gecersiz_govde' }) }
  }
  const geriGun =
    typeof ham === 'object' && ham !== null && !Array.isArray(ham)
      ? (ham as Record<string, unknown>)['geriGun']
      : undefined
  if (geriGun === undefined) return { tamam: true, geriGun: SENKRON_VARSAYILAN_GUN }
  if (
    typeof geriGun !== 'number' ||
    !Number.isInteger(geriGun) ||
    geriGun < 1 ||
    geriGun > SENKRON_EN_COK_GUN
  ) {
    return { tamam: false, yanit: json(400, { hata: 'gecersiz_geri_gun' }) }
  }
  return { tamam: true, geriGun }
}

export async function cekiciIstegiIsle(
  istek: Request,
  bag: CekiciBagimliliklari,
): Promise<Response> {
  const log = bag.log ?? (() => undefined)

  if (istek.method !== 'POST') {
    return json(405, { hata: 'yontem_desteklenmiyor' }, { allow: 'POST' })
  }

  if (bag.cronGizli === undefined || bag.cronGizli.length < EN_AZ_GIZLI_UZUNLUK) {
    log('503 cron_gizli_eksik')
    return json(503, { hata: 'yapilandirma_eksik' })
  }
  const gelen = istek.headers.get(CRON_BASLIGI) ?? ''
  if (!(await gizliEsitMi(gelen, bag.cronGizli))) {
    log('401 yetkisiz')
    return json(401, { hata: 'yetkisiz' })
  }

  const govde = await govdeOku(istek)
  if (!govde.tamam) return govde.yanit

  let kullanicilar: readonly KullaniciAyari[]
  try {
    kullanicilar = await bag.kullanicilar()
  } catch {
    log('500 kullanicilar')
    return json(500, { hata: 'sunucu' })
  }

  const simdi = bag.simdi()
  const chess = bosSonuc()
  const hevy = bosSonuc()
  const hevyAcik = bag.hevyKullaniciId !== null && UUID_DESENI.test(bag.hevyKullaniciId)
  let atlanan = 0

  for (const [sira, kullanici] of kullanicilar.entries()) {
    if (sira >= EN_COK_KULLANICI) {
      atlanan = kullanicilar.length - EN_COK_KULLANICI
      break
    }
    const ayarlar = { gunBaslangici: kullanici.gunBaslangici, saatDilimi: kullanici.saatDilimi }

    if (kullanici.chessComKullanici) {
      try {
        const pencere = senkronPenceresi(simdi, ayarlar, govde.geriGun)
        const oyunlar = await bag.chessComOyunlari(
          kullanici.chessComKullanici.toLowerCase(),
          chessComAyAnahtarlari(pencere),
        )
        await bag.esitle({
          userId: kullanici.userId,
          kaynak: CHESS_COM_KAYNAGI,
          metrikler: CHESS_COM_METRIKLERI,
          ilk: pencere.ilk,
          son: pencere.son,
          satirlar: chessComGunlukSatirlari(oyunlar, ayarlar, pencere),
          eksikleriSil: true,
        })
        chess.tamam += 1
      } catch (hata) {
        hataKaydet(chess, hataKodu(hata))
      }
    }

    // Hevy yalnizca sunucuda yapilandirilmis tek hesap icin: baska bir hesap hevy_etkin acsa da atlanir.
    if (hevyAcik && kullanici.hevyEtkin && kullanici.userId === bag.hevyKullaniciId) {
      try {
        const pencere = senkronPenceresi(simdi, ayarlar, govde.geriGun)
        const { antrenmanlar, tam } = await bag.hevyAntrenmanlari(pencere.baslangicMs)
        await bag.esitle({
          userId: kullanici.userId,
          kaynak: HEVY_KAYNAGI,
          metrikler: HEVY_METRIKLERI,
          ilk: pencere.ilk,
          son: pencere.son,
          satirlar: hevyGunlukSatirlari(antrenmanlar, ayarlar, pencere),
          // Pencerenin basina ulasilamadiysa eksik satirlar silinmez (yanlis silmeyi onler).
          eksikleriSil: tam,
        })
        hevy.tamam += 1
      } catch (hata) {
        hataKaydet(hevy, hataKodu(hata))
      }
    }
  }

  log(
    `200 chess_com tamam=${chess.tamam} hata=${chess.hata} hevy tamam=${hevy.tamam} hata=${hevy.hata}` +
      (hevyAcik ? '' : ' hevy_kapali') +
      (atlanan > 0 ? ` atlanan=${atlanan}` : ''),
  )
  return json(200, {
    surum: YANIT_SURUMU,
    sonuc: { chess_com: chess, hevy: hevyAcik ? hevy : { ...hevy, kapali: true } },
    ...(atlanan > 0 ? { atlanan } : {}),
  })
}
