/**
 * Son başarılı yanıtın çevrimdışı önbelleği. `file://` altında `localStorage` tüm yerel sayfalarla
 * paylaşılabildiği için cihaz anahtarı ASLA yazılmaz: yalnızca anahtarın 11 karakterlik öneki
 * (`ck_xxxxxxxx`) bir ad olarak kullanılır, değer olarak yalnızca sunucu yanıtı saklanır.
 */
export const ONBELLEK_SURUMU = 'v1'

const onekAdi = (onek: string) => `checkpaper:arkaplan:${ONBELLEK_SURUMU}:${onek}`

export interface OnbellekKaydi {
  alindi: number
  sunucuZamani: string
  veri: unknown
}

export function anahtardanOnek(anahtar: string): string {
  return anahtar.slice(0, 11)
}

function depo(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export function onbellekOku(onek: string, kaynak: Storage | null = depo()): OnbellekKaydi | null {
  if (!kaynak) return null
  try {
    const ham = kaynak.getItem(onekAdi(onek))
    if (ham === null) return null
    const kayit: unknown = JSON.parse(ham)
    if (typeof kayit !== 'object' || kayit === null) return null
    const n = kayit as Record<string, unknown>
    if (typeof n['alindi'] !== 'number' || typeof n['sunucuZamani'] !== 'string') return null
    return { alindi: n['alindi'], sunucuZamani: n['sunucuZamani'], veri: n['veri'] }
  } catch {
    return null
  }
}

export function onbellekYaz(
  onek: string,
  kayit: OnbellekKaydi,
  kaynak: Storage | null = depo(),
): void {
  try {
    kaynak?.setItem(onekAdi(onek), JSON.stringify(kayit))
  } catch {
    // Kota dolu ya da depo kapalı: önbellek isteğe bağlıdır.
  }
}

export function onbellekSil(onek: string, kaynak: Storage | null = depo()): void {
  try {
    kaynak?.removeItem(onekAdi(onek))
  } catch {
    // Yoksay.
  }
}
