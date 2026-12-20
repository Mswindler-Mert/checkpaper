import { gunAnahtariYap, type Girdi, type ManuelIsaret } from '@checkpaper/core'

import type { IsaretGirdisi, IsaretSonucu } from './istemci.ts'

export type IsaretHataNedeni = Exclude<IsaretSonucu, 'tamam'>

export interface IyimserIslem {
  id: number
  hedefId: string
  hedefBaslik: string
  isaretler: IsaretGirdisi[]
  durum: 'gonderiliyor' | 'onaylandi'
  onayNesli: number | null
}

export interface GeriAlmaHatasi {
  id: number
  hedefId: string
  hedefBaslik: string
  neden: Exclude<IsaretSonucu, 'tamam'>
  isaretler: IsaretGirdisi[]
}

/**
 * Bekleyen ve yeni onaylanmış iyimser işaretleri `Girdi` üzerine sırayla uygular.
 * İşlem yoksa `girdi` referansını olduğu gibi korur (`WeakMap` önbellekleri bozulmaz).
 */
export function iyimserIsaretleriUygula(girdi: Girdi, islemler: readonly IyimserIslem[]): Girdi {
  if (islemler.length === 0) return girdi

  const yeniIsaretler: ManuelIsaret[] = [...girdi.isaretler]

  for (const islem of islemler) {
    for (const isaret of islem.isaretler) {
      const tarih = gunAnahtariYap(isaret.tarih)
      for (let i = yeniIsaretler.length - 1; i >= 0; i--) {
        const mevcut = yeniIsaretler[i]
        if (mevcut && mevcut.hedefId === isaret.goal_id && mevcut.tarih === tarih) {
          yeniIsaretler.splice(i, 1)
        }
      }
      if (isaret.deger !== null) {
        yeniIsaretler.push({
          hedefId: isaret.goal_id,
          tarih,
          deger: isaret.deger,
          not: isaret.not ?? '',
        })
      }
    }
  }

  return { ...girdi, isaretler: yeniIsaretler }
}

/**
 * Yalnızca onaylandıktan SONRA başlatılmış (`onayNesli < tamamlananNesil`) bir GET yanıtı
 * geldiğinde ilgili iyimser işlemleri listeden düşürür; böylece ara GET'lerde kırpışma olmaz.
 */
export function onaylanmisIslemleriTemizle(
  islemler: readonly IyimserIslem[],
  tamamlananNesil: number,
): IyimserIslem[] {
  const silinecekVar = islemler.some(
    (islem) =>
      islem.durum === 'onaylandi' && islem.onayNesli !== null && islem.onayNesli < tamamlananNesil,
  )
  if (!silinecekVar) return islemler as IyimserIslem[]

  return islemler.filter(
    (islem) =>
      !(
        islem.durum === 'onaylandi' &&
        islem.onayNesli !== null &&
        islem.onayNesli < tamamlananNesil
      ),
  )
}

export function tekrarDenenebilirMi(neden: Exclude<IsaretSonucu, 'tamam'>): boolean {
  switch (neden) {
    case 'hata':
    case 'zaman_asimi':
    case 'cevrimdisi':
      return true
    case 'kapsam_yok':
    case 'yetkisiz':
      return false
  }
}

export function isaretHataMesaji(neden: Exclude<IsaretSonucu, 'tamam'>, baslik: string): string {
  switch (neden) {
    case 'kapsam_yok':
      return `${baslik}: bu anahtarın tik izni yok — değişiklik geri alındı. Panelden yeni Lively anahtarı oluştur.`
    case 'yetkisiz':
      return `${baslik}: cihaz anahtarı geçersiz veya iptal edilmiş — değişiklik geri alındı.`
    case 'cevrimdisi':
      return `${baslik} kaydedilemedi (internet bağlantısı yok) — değişiklik geri alındı.`
    case 'zaman_asimi':
      return `${baslik} kaydedilemedi (sunucu yanıt vermedi) — değişiklik geri alındı.`
    case 'hata':
      return `${baslik} kaydedilemedi — değişiklik geri alındı.`
  }
}
