import { gunFarki, type GunAnahtari, type GunlukMetrik } from '@checkpaper/core'

import type { CihazSatiri } from '../db/donustur.ts'

const DAKIKA_MS = 60_000
const SAAT_MS = 60 * DAKIKA_MS
const GUN_MS = 24 * SAAT_MS
/** Telefon arka planda kendisi gönderir; bir gün susması kullanılmamasından değil, bir sorundandır. */
const SESSIZLIK_MS = GUN_MS
const ADIM_SESSIZLIK_GUN = 2
/** Bu kadar zamandır susan telefon artık kullanılmıyordur: uyarı biter, son veri zamanı yazılı kalır. */
const BIRAKILDI_GUN = 14

export interface VeriNabzi {
  metin: string
  uyari: boolean
}

type NabizCihazi = Pick<CihazSatiri, 'ad' | 'tur' | 'son_gorulme' | 'iptal_edildi'>

export function gecenSureMetni(ms: number): string {
  if (ms < 2 * DAKIKA_MS) return 'az önce'
  if (ms < SAAT_MS) return `${Math.floor(ms / DAKIKA_MS)} dk önce`
  if (ms < GUN_MS) return `${Math.floor(ms / SAAT_MS)} saat önce`
  return `${Math.floor(ms / GUN_MS)} gün önce`
}

/**
 * Telefon verisinin durumu: son ne zaman geldi, kesildi mi? Yalnız en son görülen telefona bakılır;
 * çekmecedeki tablet ya da kapalı bilgisayar uyarı çıkarmaz. Hiç veri göndermemiş kurulumda `null`.
 */
export function veriNabzi(
  cihazlar: readonly NabizCihazi[],
  metrikler: readonly GunlukMetrik[],
  bugun: GunAnahtari,
  simdiMs: number,
): VeriNabzi | null {
  let telefon: { ad: string; ms: number } | null = null
  for (const c of cihazlar) {
    if (c.tur !== 'android' || c.iptal_edildi !== null || c.son_gorulme === null) continue
    const ms = Date.parse(c.son_gorulme)
    if (!telefon || ms > telefon.ms) telefon = { ad: c.ad, ms }
  }
  if (!telefon) return null

  const gecen = Math.max(0, simdiMs - telefon.ms)
  const gun = Math.floor(gecen / GUN_MS)
  if (gecen >= SESSIZLIK_MS && gun < BIRAKILDI_GUN) {
    return { metin: `${telefon.ad} ${gun} gündür veri göndermiyor`, uyari: true }
  }

  // Telefon konuşuyor ama adım gelmiyorsa Health Connect izni düşmüştür.
  let sonAdim: GunAnahtari | null = null
  for (const m of metrikler) {
    if (m.metrik === 'adim' && (sonAdim === null || m.tarih > sonAdim)) sonAdim = m.tarih
  }
  const adimGun = sonAdim === null ? 0 : gunFarki(sonAdim, bugun)
  if (gecen < SESSIZLIK_MS && adimGun >= ADIM_SESSIZLIK_GUN && adimGun < BIRAKILDI_GUN) {
    return { metin: `Adım verisi ${adimGun} gündür gelmiyor`, uyari: true }
  }
  return { metin: `${telefon.ad}: son veri ${gecenSureMetni(gecen)}`, uyari: false }
}
