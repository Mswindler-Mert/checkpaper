/**
 * Lively "Customise" menüsündeki değerleri sayfaya `livelyPropertyListener(ad, deger)` ile iletir
 * (sayfa açılırken kayıtlı her değer için bir kez, sonra her değişiklikte).
 *
 * Cihaz anahtarı yalnızca bellekte tutulur; ekrana, URL'ye, konsola veya önbelleğe yazılmaz.
 */
import { temaCoz, type TemaKimligi } from './tema.ts'

export interface LivelyAyarlari {
  /** Panelden üretilen `ck_<önek>_<gizli>` anahtarı (boşsa girilmemiş). */
  cihazAnahtari: string
  /** Boşsa build'deki `VITE_SUPABASE_URL` kullanılır (self-host için değiştirilebilir). */
  sunucuAdresi: string
  /** Arkaplan teması (Lively açılır listesi; geliştirmede `?tema=kuzey`). */
  tema: TemaKimligi
  /** Görev kutusunun görünürlüğü (Lively onay kutusu; alan gönderilmezse açık sayılır). */
  gorevleriGoster: boolean
}

type Dinleyici = (ayarlar: LivelyAyarlari) => void

let ayarlar: LivelyAyarlari = {
  cihazAnahtari: '',
  sunucuAdresi: '',
  tema: temaCoz(new URLSearchParams(window.location.search).get('tema')),
  gorevleriGoster: true,
}
const dinleyiciler = new Set<Dinleyici>()

declare global {
  interface Window {
    livelyPropertyListener?: (ad: string, deger: unknown) => void
  }
}

window.livelyPropertyListener = (ad, deger) => {
  if (ad === 'tema') {
    ayarlar = { ...ayarlar, tema: temaCoz(deger) }
    for (const d of dinleyiciler) d(ayarlar)
    return
  }
  if (ad === 'gorevleriGoster') {
    if (typeof deger !== 'boolean') return
    ayarlar = { ...ayarlar, gorevleriGoster: deger }
    for (const d of dinleyiciler) d(ayarlar)
    return
  }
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
