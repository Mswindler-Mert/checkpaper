export const ANAHTAR_DESENI = /^ck_[0-9a-f]{8}_[0-9a-f]{64}$/

export const GETIR_ZAMAN_ASIMI_MS = 12_000
export const ISARET_ZAMAN_ASIMI_MS = 10_000

export type BaglantiHataNedeni = 'cevrimdisi' | 'zaman_asimi' | 'sunucu' | 'ag'

export interface ArkaplanYaniti {
  surum: number
  sunucuZamani: string
  veri: unknown
}

export type GetirSonucu =
  | { tur: 'tamam'; yanit: ArkaplanYaniti }
  | { tur: 'yetkisiz' }
  | { tur: 'hata'; neden: BaglantiHataNedeni }

export type IsaretSonucu =
  'tamam' | 'kapsam_yok' | 'yetkisiz' | 'cevrimdisi' | 'zaman_asimi' | 'hata'

export interface IsaretGirdisi {
  goal_id: string
  tarih: string
  deger: number | null
  not?: string
}

export interface IstekSecenekleri {
  zamanAsimiMs?: number
  signal?: AbortSignal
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
  const yerel =
    url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]'
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && yerel)) return null
  return `${url.origin}/functions/v1/arkaplan`
}

function yanitMi(deger: unknown): deger is ArkaplanYaniti {
  if (typeof deger !== 'object' || deger === null) return false
  const n = deger as Record<string, unknown>
  return n['surum'] === 1 && typeof n['sunucuZamani'] === 'string' && 'veri' in n
}

function cevrimdisiMi(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

async function zamanAsimliIstek<T>(
  zamanAsimiMs: number,
  disSignal: AbortSignal | undefined,
  calistir: (signal: AbortSignal) => Promise<T>,
  hataCoz: (zamanAsimiOldu: boolean) => T,
): Promise<T> {
  if (disSignal?.aborted) {
    return hataCoz(false)
  }

  const denetleyici = new AbortController()
  let zamanAsimiOldu = false

  const disIptal = () => {
    denetleyici.abort(disSignal?.reason)
  }
  disSignal?.addEventListener('abort', disIptal, { once: true })

  const zamanlayici = setTimeout(() => {
    zamanAsimiOldu = true
    denetleyici.abort('zaman_asimi')
  }, zamanAsimiMs)

  const iptalSozu = new Promise<never>((_, reddet) => {
    denetleyici.signal.addEventListener(
      'abort',
      () => {
        reddet(denetleyici.signal.reason ?? new Error('iptal'))
      },
      { once: true },
    )
  })

  try {
    return await Promise.race([(async () => calistir(denetleyici.signal))(), iptalSozu])
  } catch {
    return hataCoz(zamanAsimiOldu)
  } finally {
    clearTimeout(zamanlayici)
    disSignal?.removeEventListener('abort', disIptal)
  }
}

/**
 * `arkaplan` ucundan veriyi çeker. Anahtar yalnızca istek başlığında gider (URL'ye yazılmaz).
 * 401 → `yetkisiz` (iptal/geçersiz anahtar), diğer sorunlar nedenine göre sınıflanmış `hata`.
 */
export async function arkaplanVerisiGetir(
  uc: string,
  anahtar: string,
  getir: typeof fetch = fetch,
  secenekler?: IstekSecenekleri,
): Promise<GetirSonucu> {
  if (getir === fetch && cevrimdisiMi()) {
    return { tur: 'hata', neden: 'cevrimdisi' }
  }
  const zamanAsimiMs = secenekler?.zamanAsimiMs ?? GETIR_ZAMAN_ASIMI_MS
  return zamanAsimliIstek<GetirSonucu>(
    zamanAsimiMs,
    secenekler?.signal,
    async (signal) => {
      const yanit = await getir(uc, {
        method: 'GET',
        headers: { 'x-checkpaper-anahtar': anahtar },
        cache: 'no-store',
        signal,
      })
      if (yanit.status === 401) return { tur: 'yetkisiz' }
      if (!yanit.ok) return { tur: 'hata', neden: 'sunucu' }
      let govde: unknown
      try {
        govde = await yanit.json()
      } catch {
        if (signal.aborted && signal.reason === 'zaman_asimi') {
          return { tur: 'hata', neden: 'zaman_asimi' }
        }
        return { tur: 'hata', neden: 'sunucu' }
      }
      return yanitMi(govde) ? { tur: 'tamam', yanit: govde } : { tur: 'hata', neden: 'sunucu' }
    },
    (zamanAsimiOldu) => ({
      tur: 'hata',
      neden: zamanAsimiOldu ? 'zaman_asimi' : cevrimdisiMi() ? 'cevrimdisi' : 'ag',
    }),
  )
}

/**
 * `arkaplan` ucuna manuel işaret (tik/silme) gönderir. Anahtar yalnızca istek başlığında gider.
 * 200 → `tamam`, 403 → `kapsam_yok`, 401 → `yetkisiz`, zaman aşımı/çevrimdışı/diğer → ilgili hata.
 */
export async function isaretGonder(
  uc: string,
  anahtar: string,
  isaretler: IsaretGirdisi[],
  getir: typeof fetch = fetch,
  secenekler?: IstekSecenekleri,
): Promise<IsaretSonucu> {
  if (getir === fetch && cevrimdisiMi()) {
    return 'cevrimdisi'
  }
  const zamanAsimiMs = secenekler?.zamanAsimiMs ?? ISARET_ZAMAN_ASIMI_MS
  return zamanAsimliIstek<IsaretSonucu>(
    zamanAsimiMs,
    secenekler?.signal,
    async (signal) => {
      const yanit = await getir(uc, {
        method: 'POST',
        headers: {
          'x-checkpaper-anahtar': anahtar,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ isaretler }),
        cache: 'no-store',
        signal,
      })
      if (yanit.status === 401) return 'yetkisiz'
      if (yanit.status === 403) return 'kapsam_yok'
      return yanit.ok ? 'tamam' : 'hata'
    },
    (zamanAsimiOldu) => (zamanAsimiOldu ? 'zaman_asimi' : cevrimdisiMi() ? 'cevrimdisi' : 'hata'),
  )
}
