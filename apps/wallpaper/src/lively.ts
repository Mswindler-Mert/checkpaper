/**
 * Lively "Customise" menüsündeki değerleri sayfaya `livelyPropertyListener(ad, deger)` ile iletir
 * (sayfa açılırken kayıtlı her değer için bir kez, sonra her değişiklikte).
 *
 * Cihaz anahtarı yalnızca bellekte tutulur; ekrana, URL'ye veya konsola yazılmaz.
 */
type Dinleyici = (anahtarVar: boolean) => void

let cihazAnahtari = ''
const dinleyiciler = new Set<Dinleyici>()

declare global {
  interface Window {
    livelyPropertyListener?: (ad: string, deger: unknown) => void
  }
}

window.livelyPropertyListener = (ad, deger) => {
  if (ad === 'cihazAnahtari' && typeof deger === 'string') {
    cihazAnahtari = deger.trim()
    for (const d of dinleyiciler) d(cihazAnahtari !== '')
  }
}

export function cihazAnahtariVarMi(): boolean {
  return cihazAnahtari !== ''
}

export function cihazAnahtariDinle(dinleyici: Dinleyici): () => void {
  dinleyiciler.add(dinleyici)
  return () => dinleyiciler.delete(dinleyici)
}
