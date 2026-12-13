// Harici API istemcileri (Hevy, Chess.com). `fetch` disaridan verilir, bu yuzden Vitest'te sahte
// fetch ile test edilir. Anahtarlar ve kullanici adlari asla loglanmaz; hatalar yalnizca kisa bir kod tasir.
import type {
  ChessComAyi,
  ChessComOyunu,
  HevyAntrenmani,
} from '../../../packages/core/src/index.ts'

export type FetchFn = (girdi: string, init?: RequestInit) => Promise<Response>

/** `kod` loglanabilir, kullanici verisi icermeyen kisa bir sebeptir (ör. `hevy_yetki`). */
export class KaynakHatasi extends Error {
  readonly kod: string
  constructor(kod: string) {
    super(kod)
    this.name = 'KaynakHatasi'
    this.kod = kod
  }
}

export const VARSAYILAN_USER_AGENT = 'checkpaper-sync/1.0 (open-source self-hosted goal tracker)'
const ISTEK_ZAMAN_ASIMI_MS = 10_000
const GUN_MS = 24 * 60 * 60 * 1000

const HEVY_TABAN = 'https://api.hevyapp.com/v1'
const HEVY_SAYFA_BOYUTU = 10
export const HEVY_EN_COK_SAYFA = 20

const CHESS_COM_TABAN = 'https://api.chess.com/pub/player'
export const CHESS_COM_KULLANICI_DESENI = /^[a-z0-9_-]{3,25}$/

function nesne(deger: unknown): Record<string, unknown> | null {
  return typeof deger === 'object' && deger !== null && !Array.isArray(deger)
    ? (deger as Record<string, unknown>)
    : null
}

async function jsonIste(
  fetchFn: FetchFn,
  url: string,
  basliklar: Record<string, string>,
  onek: string,
): Promise<{ durum: number; govde: unknown }> {
  let yanit: Response
  try {
    yanit = await fetchFn(url, {
      method: 'GET',
      headers: { accept: 'application/json', ...basliklar },
      signal: AbortSignal.timeout(ISTEK_ZAMAN_ASIMI_MS),
    })
  } catch {
    throw new KaynakHatasi(`${onek}_ag`)
  }

  if (yanit.status === 401 || yanit.status === 403) throw new KaynakHatasi(`${onek}_yetki`)
  if (yanit.status === 429) throw new KaynakHatasi(`${onek}_limit`)
  if (yanit.status === 404 || yanit.status === 410) return { durum: yanit.status, govde: null }
  if (!yanit.ok) throw new KaynakHatasi(`${onek}_http_${yanit.status}`)

  try {
    return { durum: yanit.status, govde: await yanit.json() }
  } catch {
    throw new KaynakHatasi(`${onek}_govde`)
  }
}

export interface HevyAntrenmanSonucu {
  antrenmanlar: HevyAntrenmani[]
  /** Pencerenin basina kadar eksiksiz okunduysa `true`; sayfa sinirina takildiysa `false`. */
  tam: boolean
}

/** Hevy antrenmanlarini en yeniden eskiye sayfalar; tum sayfa pencere basindan eskiyse durur. */
export async function hevyAntrenmanlariGetir(
  fetchFn: FetchFn,
  anahtar: string,
  pencereBaslangicMs: number,
  userAgent: string = VARSAYILAN_USER_AGENT,
): Promise<HevyAntrenmanSonucu> {
  const antrenmanlar: HevyAntrenmani[] = []
  const sinirMs = pencereBaslangicMs - GUN_MS

  for (let sayfa = 1; sayfa <= HEVY_EN_COK_SAYFA; sayfa += 1) {
    const { durum, govde } = await jsonIste(
      fetchFn,
      `${HEVY_TABAN}/workouts?page=${sayfa}&pageSize=${HEVY_SAYFA_BOYUTU}`,
      { 'api-key': anahtar, 'user-agent': userAgent },
      'hevy',
    )
    if (durum === 404) {
      // Hevy, sayfa sinirini asinca 404 donebilir: o zamana kadar okunanlar eksiksizdir. Ilk sayfa hatadir.
      if (sayfa === 1) throw new KaynakHatasi('hevy_http_404')
      return { antrenmanlar, tam: true }
    }

    const kok = nesne(govde)
    const liste = kok?.['workouts']
    if (!Array.isArray(liste)) throw new KaynakHatasi('hevy_govde')

    let sayfadaYeni = 0
    for (const oge of liste) {
      const a = nesne(oge)
      if (!a) continue
      const baslangic =
        typeof a['start_time'] === 'string' ? Date.parse(a['start_time']) : Number.NaN
      antrenmanlar.push({
        id: typeof a['id'] === 'string' ? a['id'] : null,
        title: typeof a['title'] === 'string' ? a['title'] : null,
        start_time: typeof a['start_time'] === 'string' ? a['start_time'] : null,
      })
      if (!Number.isNaN(baslangic) && baslangic >= sinirMs) sayfadaYeni += 1
    }

    const sayfaSayisi = typeof kok?.['page_count'] === 'number' ? kok['page_count'] : sayfa
    if (liste.length === 0 || sayfa >= sayfaSayisi) return { antrenmanlar, tam: true }
    if (sayfadaYeni === 0) return { antrenmanlar, tam: true }
  }
  return { antrenmanlar, tam: false }
}

/**
 * Chess.com aylik arsivlerini sirayla okur. Ay arsivi 404 donerse kullanicinin var olup olmadigi
 * arsiv listesiyle dogrulanir: varsa o ay bos sayilir, yoksa `chess_com_kullanici_yok` firlatilir.
 */
export async function chessComOyunlariGetir(
  fetchFn: FetchFn,
  kullanici: string,
  aylar: readonly ChessComAyi[],
  userAgent: string = VARSAYILAN_USER_AGENT,
): Promise<ChessComOyunu[]> {
  if (!CHESS_COM_KULLANICI_DESENI.test(kullanici)) {
    throw new KaynakHatasi('chess_com_kullanici_gecersiz')
  }
  const basliklar = { 'user-agent': userAgent }
  const taban = `${CHESS_COM_TABAN}/${encodeURIComponent(kullanici)}`
  const oyunlar: ChessComOyunu[] = []

  for (const { yil, ay } of aylar) {
    const { durum, govde } = await jsonIste(
      fetchFn,
      `${taban}/games/${yil}/${String(ay).padStart(2, '0')}`,
      basliklar,
      'chess_com',
    )

    if (durum === 404 || durum === 410) {
      const arsiv = await jsonIste(fetchFn, `${taban}/games/archives`, basliklar, 'chess_com')
      if (arsiv.durum !== 200) throw new KaynakHatasi('chess_com_kullanici_yok')
      continue
    }

    const liste = nesne(govde)?.['games']
    if (!Array.isArray(liste)) throw new KaynakHatasi('chess_com_govde')
    for (const oge of liste) {
      const o = nesne(oge)
      if (!o) continue
      oyunlar.push({
        end_time: typeof o['end_time'] === 'number' ? o['end_time'] : null,
        uuid: typeof o['uuid'] === 'string' ? o['uuid'] : null,
        url: typeof o['url'] === 'string' ? o['url'] : null,
      })
    }
  }
  return oyunlar
}
