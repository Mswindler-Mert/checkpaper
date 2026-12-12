export const ANAHTAR_DESENI = /^ck_[0-9a-f]{8}_[0-9a-f]{64}$/

export interface ArkaplanYaniti {
  surum: number
  sunucuZamani: string
  veri: unknown
}

export type GetirSonucu =
  { tur: 'tamam'; yanit: ArkaplanYaniti } | { tur: 'yetkisiz' } | { tur: 'hata' }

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
