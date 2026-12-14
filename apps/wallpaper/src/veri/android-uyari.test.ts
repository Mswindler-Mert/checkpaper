// Android bildirim hesabı (android/.../HedefUyarilari.kt) ile `core` arasındaki eşdeğerlik testi.
// İki taraf da aynı fixture'ı okur: android/app/src/test/resources/uyari_vakalari.json.
// Bu test core'un o fixture'daki beklenen değerleri verdiğini doğrular; Kotlin testi de aynı beklentiyi
// doğrular. Biri sapınca CI'daki ilgili iş kırılır.
import {
  bugun,
  gunlukKartlariHesapla,
  oturumMetrikKurali,
  tempoHesapla,
  type Girdi,
} from '@checkpaper/core'
import { describe, expect, it } from 'vitest'

import vakaMetni from '../../../../android/app/src/test/resources/uyari_vakalari.json?raw'

import { apiVerisiniGirdiyeCevir } from './donustur.ts'

interface Vaka {
  ad: string
  simdi: string
  veri: unknown
  beklenen: { hedefId: string; degerDk: number; limitDk: number; durum: string }[]
}

const vakalar = JSON.parse(vakaMetni) as Vaka[]

function coreOlcumleri(girdi: Girdi, simdi: Date) {
  const gun = bugun(simdi, girdi.ayarlar)
  return gunlukKartlariHesapla(gun, gun, girdi)
    .filter(
      (k) =>
        k.periyot === 'gunluk' &&
        k.yon === 'en_cok' &&
        oturumMetrikKurali(k.metrik) !== undefined &&
        k.deger !== undefined,
    )
    .map((k) => ({
      hedefId: k.hedefId,
      degerDk: k.deger as number,
      limitDk: k.tamEsik,
      durum: tempoHesapla(k, simdi, girdi.ayarlar).durum.toUpperCase(),
    }))
}

describe('Android uyarı fixture eşdeğerliği (core tarafı)', () => {
  it('fixture boş değil', () => {
    expect(vakalar.length).toBeGreaterThanOrEqual(8)
  })

  for (const vaka of vakalar) {
    it(`vaka: ${vaka.ad}`, () => {
      const girdi = apiVerisiniGirdiyeCevir(vaka.veri)
      const olcumler = coreOlcumleri(girdi, new Date(vaka.simdi))
      expect(olcumler).toHaveLength(vaka.beklenen.length)
      for (const beklenen of vaka.beklenen) {
        const bulunan = olcumler.find((o) => o.hedefId === beklenen.hedefId)
        expect(bulunan, `${beklenen.hedefId} bulunamadı`).toBeDefined()
        expect(bulunan?.degerDk).toBeCloseTo(beklenen.degerDk, 9)
        expect(bulunan?.limitDk).toBe(beklenen.limitDk)
        // core tempo: yolunda / geride / yetismez  <->  Kotlin TempoDurumu
        const eslesen = { yolunda: 'YOLUNDA', geride: 'GERIDE', yetismez: 'YETISMEZ' } as const
        const ham = bulunan?.durum.toLowerCase() as keyof typeof eslesen
        expect(eslesen[ham]).toBe(beklenen.durum)
      }
    })
  }
})
