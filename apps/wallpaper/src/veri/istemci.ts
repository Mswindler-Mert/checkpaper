export const ANAHTAR_DESENI = /^ck_[0-9a-f]{8}_[0-9a-f]{64}$/

export interface ArkaplanYaniti {
  surum: number
  sunucuZamani: string
  veri: unknown
}

export type GetirSonucu =
  { tur: 'tamam'; yanit: ArkaplanYaniti } | { tur: 'yetkisiz' } | { tur: 'hata' }

export type IsaretSonucu = 'tamam' | 'kapsam_yok' | 'yetkisiz' | 'hata'

export interface IsaretGirdisi {
  goal_id: string
  tarih: string
  deger: number | null
  not?: string
}

/** Sunucu adresini normalleştirir; geçersiz (veya https olmayan, localhost dışı) adreste `null` döner. */
export function uctanAdresiOlustur(sunucuAdresi: string): string | null {
  const temiz = sunucuAdresi.trim().replace(/\/+$/, '')
  if (temiz === '') return null
  let url: URL
  try {
    url = new URL(temiz)
  } catch {
    return null
  }
  const yerel = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && yerel)) return null
  return `${url.origin}/functions/v1/arkaplan`
}

function yanitMi(deger: unknown): deger is ArkaplanYaniti {
  if (typeof deger !== 'object' || deger === null) return false
  const n = deger as Record<string, unknown>
  return n['surum'] === 1 && typeof n['sunucuZamani'] === 'string' && 'veri' in n
}

/**
 * `arkaplan` ucundan veriyi çeker. Anahtar yalnızca istek başlığında gider (URL'ye yazılmaz).
 * 401 → `yetkisiz` (iptal/geçersiz anahtar), diğer her sorun (ağ, 5xx, bozuk yanıt) → `hata`.
 */
export async function arkaplanVerisiGetir(
  uc: string,
  anahtar: string,
  getir: typeof fetch = fetch,
): Promise<GetirSonucu> {
  try {
    const yanit = await getir(uc, {
      method: 'GET',
      headers: { 'x-checkpaper-anahtar': anahtar },
      cache: 'no-store',
    })
    if (yanit.status === 401) return { tur: 'yetkisiz' }
    if (!yanit.ok) return { tur: 'hata' }
    const govde: unknown = await yanit.json()
    return yanitMi(govde) ? { tur: 'tamam', yanit: govde } : { tur: 'hata' }
  } catch {
    return { tur: 'hata' }
  }
}

/**
 * `arkaplan` ucuna manuel işaret (tik/silme) gönderir. Anahtar yalnızca istek başlığında gider.
 * 200 → `tamam`, 403 → `kapsam_yok` (salt okunur anahtar), 401 → `yetkisiz`, diğer → `hata`.
 */
export async function isaretGonder(
  uc: string,
  anahtar: string,
  isaretler: IsaretGirdisi[],
  getir: typeof fetch = fetch,
): Promise<IsaretSonucu> {
  try {
    const yanit = await getir(uc, {
      method: 'POST',
      headers: {
        'x-checkpaper-anahtar': anahtar,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ isaretler }),
      cache: 'no-store',
    })
    if (yanit.status === 401) return 'yetkisiz'
    if (yanit.status === 403) return 'kapsam_yok'
    return yanit.ok ? 'tamam' : 'hata'
  } catch {
    return 'hata'
  }
}
