/**
 * Lively "Customise" menüsündeki değerleri sayfaya `livelyPropertyListener(ad, deger)` ile iletir
 * (sayfa açılırken kayıtlı her değer için bir kez, sonra her değişiklikte).
 *
 * Cihaz anahtarı yalnızca bellekte tutulur; ekrana, URL'ye, konsola veya önbelleğe yazılmaz.
 */
export interface LivelyAyarlari {
  /** Panelden üretilen `ck_<önek>_<gizli>` anahtarı (boşsa girilmemiş). */
  cihazAnahtari: string
  /** Boşsa build'deki `VITE_SUPABASE_URL` kullanılır (self-host için değiştirilebilir). */
  sunucuAdresi: string
}

type Dinleyici = (ayarlar: LivelyAyarlari) => void

let ayarlar: LivelyAyarlari = { cihazAnahtari: '', sunucuAdresi: '' }
const dinleyiciler = new Set<Dinleyici>()

declare global {
  interface Window {
    livelyPropertyListener?: (ad: string, deger: unknown) => void
  }
}

window.livelyPropertyListener = (ad, deger) => {
  if (typeof deger !== 'string') return
  if (ad === 'cihazAnahtari') {
    ayarlar = { ...ayarlar, cihazAnahtari: deger.trim() }
  } else if (ad === 'sunucuAdresi') {
    ayarlar = { ...ayarlar, sunucuAdresi: deger.trim() }
  } else {
    return
  }
  for (const d of dinleyiciler) d(ayarlar)
}

export function livelyAyarlariniAl(): LivelyAyarlari {
  return ayarlar
}

export function livelyAyarlariniDinle(dinleyici: Dinleyici): () => void {
  dinleyiciler.add(dinleyici)
  return () => dinleyiciler.delete(dinleyici)
}
