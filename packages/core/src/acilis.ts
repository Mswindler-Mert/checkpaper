import { gunAnahtari, type GunAnahtari } from './gun.ts'
import type { Ayarlar, Oturum } from './tipler.ts'

/**
 * Bir uygulamanın mantıksal güne düşen açılış sayısı: Android yardımcı her ön plan oturumunu ayrı bir
 * `sessions` satırı olarak gönderir, yani açılış sayısı = o uygulamanın paket adıyla (ör.
 * `com.instagram.android`) başlayan oturum sayısıdır. Web (Heatmap) oturumları sayılmaz.
 * Oturum, **başlangıcının** düştüğü mantıksal güne yazılır (gün sınırını aşan oturum iki kez sayılmaz).
 */
export function acilisSayilari(
  oturumlar: readonly Oturum[],
  paketAdi: string,
  ayarlar: Pick<Ayarlar, 'gunBaslangici' | 'saatDilimi'>,
): Map<GunAnahtari, number> {
  const sayilar = new Map<GunAnahtari, number>()
  const hedef = paketAdi.trim().toLowerCase()
  for (const oturum of oturumlar) {
    if (oturum.uygulama === null || oturum.uygulama.trim().toLowerCase() !== hedef) continue
    if (!Number.isFinite(oturum.baslangicMs) || oturum.bitisMs <= oturum.baslangicMs) continue
    const gun = gunAnahtari(new Date(oturum.baslangicMs), ayarlar.gunBaslangici, ayarlar.saatDilimi)
    sayilar.set(gun, (sayilar.get(gun) ?? 0) + 1)
  }
  return sayilar
}

/** Tek bir mantıksal günün açılış sayısı (bkz. {@link acilisSayilari}). */
export function acilisSayisi(
  oturumlar: readonly Oturum[],
  paketAdi: string,
  gun: GunAnahtari,
  ayarlar: Pick<Ayarlar, 'gunBaslangici' | 'saatDilimi'>,
): number {
  return acilisSayilari(oturumlar, paketAdi, ayarlar).get(gun) ?? 0
}
