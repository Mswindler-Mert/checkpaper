import { dizinAl, gunDegeri, type GirdiDizini } from './deger.ts'
import { esikDegerlendir } from './degerlendirme.ts'
import type { GunAnahtari } from './gun.ts'
import { gecerliSurum, hedefAktifMi } from './surum.ts'
import type { Girdi, Halka } from './tipler.ts'

export type HamHalka = Exclude<Halka, 'kalkan'>

/**
 * Bir günün tüm aktif günlük hedeflerine göre ham halkasını hesaplar:
 * - Aktif günlük hedef yoksa `'notr'`
 * - Hepsi tamsa `'tam'`
 * - Hepsi en az bronzsa `'bronz'`
 * - Biri bile `'yok'` ise `'yok'`
 */
export function gunHalkasi(gun: GunAnahtari, kaynak: Girdi | GirdiDizini): HamHalka {
  const dizin = dizinAl(kaynak)
  let aktifHedefSayisi = 0
  let bronzVar = false

  for (const hedef of dizin.girdi.hedefler) {
    if (hedef.periyot !== 'gunluk') continue
    const surumler = dizin.surumlerHedefeGore.get(hedef.id) ?? []
    const surum = gecerliSurum(surumler, gun)
    if (!hedefAktifMi(hedef, surum, gun)) continue

    aktifHedefSayisi += 1
    const sonuc = esikDegerlendir(hedef.yon, surum, gunDegeri(hedef, gun, dizin))
    if (sonuc === 'yok') return 'yok'
    if (sonuc === 'bronz') bronzVar = true
  }

  if (aktifHedefSayisi === 0) return 'notr'
  return bronzVar ? 'bronz' : 'tam'
}
