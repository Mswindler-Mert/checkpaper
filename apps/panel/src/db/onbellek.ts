import { dehydrate, type DehydratedState, type QueryClient } from '@tanstack/react-query'

/**
 * Son görülen veri bu cihazda (IndexedDB) saklanır: panel internet yokken de son haliyle açılır.
 * Kayıt tek kullanıcıya aittir; çıkışta ve kullanıcı değişince silinir. Oturum anahtarı burada durmaz.
 */
export interface Kullanici {
  id: string
  email: string
}

export interface OnbellekKaydi {
  surum: number
  kullanici: Kullanici
  kaydedildiMs: number
  durum: DehydratedState
}

/** Saklanan verinin biçimi değişirse artırılır; eski kayıt okunmaz. */
const SURUM = 1
const EN_ESKI_MS = 30 * 86_400_000
const YAZMA_GECIKMESI_MS = 1_500
const DEPO = 'kayitlar'
const ANAHTAR = 'son'

export function kayitGecerliMi(kayit: unknown, simdiMs: number): kayit is OnbellekKaydi {
  const k = kayit as Partial<OnbellekKaydi> | null | undefined
  return (
    k?.surum === SURUM &&
    typeof k.kullanici?.id === 'string' &&
    typeof k.kaydedildiMs === 'number' &&
    simdiMs - k.kaydedildiMs < EN_ESKI_MS &&
    Array.isArray(k.durum?.queries)
  )
}

function islem<T>(mod: IDBTransactionMode, is: (depo: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((coz, reddet) => {
    const ac = indexedDB.open('checkpaper', 1)
    ac.onupgradeneeded = () => ac.result.createObjectStore(DEPO)
    ac.onerror = () => reddet(ac.error ?? new Error('IndexedDB açılamadı'))
    ac.onsuccess = () => {
      const db = ac.result
      const tx = db.transaction(DEPO, mod)
      const istek = is(tx.objectStore(DEPO))
      tx.oncomplete = () => {
        db.close()
        coz(istek.result)
      }
      tx.onabort = tx.onerror = () => {
        db.close()
        reddet(tx.error ?? new Error('IndexedDB işlemi bitmedi'))
      }
    }
  })
}

/** Okunamayan ya da eskimiş kayıtta `null`; gizli pencerede IndexedDB kapalı olabilir. */
export async function onbellekOku(): Promise<OnbellekKaydi | null> {
  try {
    const kayit = await islem<unknown>('readonly', (d) => d.get(ANAHTAR))
    return kayitGecerliMi(kayit, Date.now()) ? kayit : null
  } catch {
    return null
  }
}

export async function onbellekSil(): Promise<void> {
  try {
    await islem('readwrite', (d) => d.delete(ANAHTAR))
  } catch {
    // Kayıt hiç açılamadıysa silinecek bir şey de yoktur.
  }
}

/** Veri geldikçe son hali yazar; dönen fonksiyon yazmayı durdurur. */
export function onbellegeYaz(queryClient: QueryClient, kullanici: Kullanici): () => void {
  let zamanlayici: ReturnType<typeof setTimeout> | undefined
  const yaz = () => {
    zamanlayici = undefined
    const durum = dehydrate(queryClient, { shouldDehydrateMutation: () => false })
    if (durum.queries.length === 0) return
    const kayit: OnbellekKaydi = { surum: SURUM, kullanici, kaydedildiMs: Date.now(), durum }
    islem('readwrite', (d) => d.put(kayit, ANAHTAR)).catch(() => {})
  }
  const birak = queryClient.getQueryCache().subscribe((olay) => {
    if (olay.type !== 'updated' || olay.action.type !== 'success') return
    zamanlayici ??= setTimeout(yaz, YAZMA_GECIKMESI_MS)
  })
  return () => {
    birak()
    clearTimeout(zamanlayici)
  }
}
