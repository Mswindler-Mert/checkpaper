import { isoHaftaGunu, type GunAnahtari } from './gun.ts'
import type { Hedef, HedefSurumu } from './tipler.ts'

/**
 * Verilen gün için geçerli hedef sürümünü döndürür (`gecerliBaslangic <= gun` olanların en yenisi).
 * Girdi dizisi sıralı olmak zorunda değildir. Hedef o gün henüz başlamamışsa `undefined` döner.
 */
export function gecerliSurum(
  surumler: readonly HedefSurumu[],
  gun: GunAnahtari,
): HedefSurumu | undefined {
  let secilen: HedefSurumu | undefined
  for (const surum of surumler) {
    if (surum.gecerliBaslangic <= gun) {
      if (secilen === undefined || surum.gecerliBaslangic > secilen.gecerliBaslangic) {
        secilen = surum
      }
    }
  }
  return secilen
}

/** Hedefe ait sürümler arasındaki en erken başlangıç gününü döndürür. */
export function ilkGecerliBaslangic(surumler: readonly HedefSurumu[]): GunAnahtari | undefined {
  let enErken: GunAnahtari | undefined
  for (const surum of surumler) {
    if (enErken === undefined || surum.gecerliBaslangic < enErken) {
      enErken = surum.gecerliBaslangic
    }
  }
  return enErken
}

/**
 * Bir hedefin verilen günde değerlendirmeye katılıp katılmayacağını belirler.
 * Haftalık hedeflerde `aktifGunler` yok sayılır.
 */
export function hedefAktifMi(
  hedef: Hedef,
  surum: HedefSurumu | undefined,
  gun: GunAnahtari,
): surum is HedefSurumu {
  if (surum === undefined) return false
  if (hedef.bitisTarihi !== null && gun > hedef.bitisTarihi) return false
  if (hedef.periyot === 'gunluk' && !surum.aktifGunler.includes(isoHaftaGunu(gun))) {
    return false
  }
  return true
}
