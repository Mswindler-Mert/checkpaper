import { gunEkle, gunFarki, type GunAnahtari } from './gun.ts'
import type { Girdi } from './tipler.ts'

/** Antrenman döngüsü: Push → Pull → Bacak → Push... */
export const ANTRENMAN_TURLERI = ['push', 'pull', 'bacak'] as const
export type AntrenmanTuru = (typeof ANTRENMAN_TURLERI)[number]

/** Hevy senkronunun tür bazında günlük sayı yazdığı `daily_metrics` metrikleri. */
export const ANTRENMAN_TUR_METRIKLERI: Readonly<Record<AntrenmanTuru, string>> = Object.freeze({
  push: 'antrenman_push',
  pull: 'antrenman_pull',
  bacak: 'antrenman_bacak',
})

/** Sıradaki antrenman için geriye en fazla kaç mantıksal gün bakılır. */
export const ANTRENMAN_GERI_BAKIS_GUN = 42

const SAYAC_METRIGI = 'antrenman_sayisi'

/** Tür belirlemesinde Türkçe/Latin ayrışımını kaldırır: "İtiş" → "itis", "Çekiş" → "cekis". */
function sadelestir(metin: string): string {
  return metin.normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').toLowerCase()
}

const TUR_DESENLERI: ReadonlyArray<readonly [AntrenmanTuru, RegExp]> = [
  ['push', /(?:^|[^a-z])(?:push|itis|itme)/],
  ['pull', /(?:^|[^a-z])(?:pull|cekis|cekme)/],
  ['bacak', /(?:^|[^a-z])(?:bacak|legs?)(?![a-z])/],
]

/**
 * Antrenman başlığından ("Push 1", "Pull A", "Bacak günü", "Leg day") türü çıkarır.
 * Hiçbiri ya da birden fazlası eşleşirse (ör. "Push Pull Legs", "Upper") `null` döner.
 */
export function antrenmanTuruCoz(baslik: string | null | undefined): AntrenmanTuru | null {
  if (!baslik) return null
  const temiz = sadelestir(baslik)
  const eslesenler = TUR_DESENLERI.filter(([, desen]) => desen.test(temiz)).map(([tur]) => tur)
  return eslesenler.length === 1 ? (eslesenler[0] ?? null) : null
}

export function sonrakiAntrenmanTuru(tur: AntrenmanTuru): AntrenmanTuru {
  const sira = ANTRENMAN_TURLERI.indexOf(tur)
  return ANTRENMAN_TURLERI[(sira + 1) % ANTRENMAN_TURLERI.length] ?? 'push'
}

export interface SiradakiAntrenman {
  siradaki: AntrenmanTuru
  son: { tur: AntrenmanTuru; tarih: GunAnahtari }
}

interface ManuelGun {
  /** Manuel işaret o günün otomatik antrenman verisini geçersiz kılar (değer 0 olsa bile). */
  tur: AntrenmanTuru | null
}

function hevyGunTuru(
  sayimlar: ReadonlyMap<AntrenmanTuru, number> | undefined,
): AntrenmanTuru | null {
  if (!sayimlar) return null
  let secilen: AntrenmanTuru | null = null
  let enCok = 0
  // Aynı gün birden çok tür varsa en çok yapılan; eşitlikte döngüde en ileride olan seçilir.
  for (const tur of ANTRENMAN_TURLERI) {
    const sayi = sayimlar.get(tur) ?? 0
    if (sayi > 0 && sayi >= enCok) {
      secilen = tur
      enCok = sayi
    }
  }
  return secilen
}

/**
 * Son bilinen antrenman türünden sıradakini türetir (Push → Pull → Bacak → Push).
 * Kaynaklar: Hevy senkronunun tür metrikleri (`kaynak = 'hevy'`) ve `antrenman_sayisi` hedeflerinin
 * manuel işaret notları ("Push 1 yapıldı"). Bir gün için manuel işaret varsa o günün Hevy verisini
 * geçersiz kılar (çift sayım kuralıyla aynı). Türü anlaşılamayan günler atlanır.
 * Hiç bilinen antrenman yoksa `null` döner.
 */
export function siradakiAntrenman(girdi: Girdi, bugunGunu: GunAnahtari): SiradakiAntrenman | null {
  const ilkGun = gunEkle(bugunGunu, -(ANTRENMAN_GERI_BAKIS_GUN - 1))

  const hedefIdleri = new Set(
    girdi.hedefler.filter((h) => h.metrik === SAYAC_METRIGI).map((h) => h.id),
  )
  const manuel = new Map<GunAnahtari, ManuelGun>()
  for (const isaret of girdi.isaretler) {
    if (!hedefIdleri.has(isaret.hedefId)) continue
    if (isaret.tarih < ilkGun || isaret.tarih > bugunGunu) continue
    const tur = isaret.deger > 0 ? antrenmanTuruCoz(isaret.not) : null
    const onceki = manuel.get(isaret.tarih)
    if (onceki === undefined || (onceki.tur === null && tur !== null)) {
      manuel.set(isaret.tarih, { tur })
    }
  }

  const turMetrikleri = new Map<string, AntrenmanTuru>(
    ANTRENMAN_TURLERI.map((tur) => [ANTRENMAN_TUR_METRIKLERI[tur], tur]),
  )
  const hevy = new Map<GunAnahtari, Map<AntrenmanTuru, number>>()
  for (const kayit of girdi.metrikler) {
    if (kayit.kaynak !== 'hevy' || kayit.deger <= 0) continue
    if (kayit.tarih < ilkGun || kayit.tarih > bugunGunu) continue
    const tur = turMetrikleri.get(kayit.metrik)
    if (tur === undefined) continue
    const gunSayimlari = hevy.get(kayit.tarih) ?? new Map<AntrenmanTuru, number>()
    gunSayimlari.set(tur, (gunSayimlari.get(tur) ?? 0) + kayit.deger)
    hevy.set(kayit.tarih, gunSayimlari)
  }

  for (let gun = bugunGunu; gun >= ilkGun; gun = gunEkle(gun, -1)) {
    const manuelGun = manuel.get(gun)
    const tur = manuelGun !== undefined ? manuelGun.tur : hevyGunTuru(hevy.get(gun))
    if (tur !== null) {
      return { siradaki: sonrakiAntrenmanTuru(tur), son: { tur, tarih: gun } }
    }
  }
  return null
}

export const ANTRENMAN_ETIKETLERI: Readonly<Record<AntrenmanTuru, string>> = Object.freeze({
  push: 'Push',
  pull: 'Pull',
  bacak: 'Bacak',
})

export interface SiradakiAntrenmanMetni {
  /** Sıradaki türün etiketi: "Pull". */
  siradaki: string
  /** Son antrenmanın kısa özeti: "Son: Push · dün". */
  ayrinti: string
}

function gunOnceMetni(fark: number): string {
  if (fark <= 0) return 'bugün'
  if (fark === 1) return 'dün'
  return `${fark} gün önce`
}

/** Kartta gösterilecek temiz metinler; bilinen antrenman yoksa `null`. */
export function siradakiAntrenmanMetni(
  siradaki: SiradakiAntrenman | null,
  bugunGunu: GunAnahtari,
): SiradakiAntrenmanMetni | null {
  if (siradaki === null) return null
  const fark = gunFarki(siradaki.son.tarih, bugunGunu)
  return {
    siradaki: ANTRENMAN_ETIKETLERI[siradaki.siradaki],
    ayrinti: `Son: ${ANTRENMAN_ETIKETLERI[siradaki.son.tur]} · ${gunOnceMetni(fark)}`,
  }
}
