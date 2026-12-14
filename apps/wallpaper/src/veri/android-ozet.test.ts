// Android widget hesabı (android/.../OzetHesabi.kt) ile `core` arasındaki eşdeğerlik testi.
// İki taraf da aynı fixture'ı okur: android/app/src/test/resources/ozet_vakalari.json (tek `veri`, birkaç "şimdi").
// Beklenenler `durumOzeti` çıktısından üretilir; bu test fixture'ın core ile güncel kaldığını doğrular,
// Kotlin testi de aynı beklentiyi doğrular. Biri sapınca CI'daki ilgili iş kırılır.
import { durumOzeti, kartDegeriBicimlendir } from '@checkpaper/core'
import { describe, expect, it } from 'vitest'

import vakaMetni from '../../../../android/app/src/test/resources/ozet_vakalari.json?raw'

import { apiVerisiniGirdiyeCevir } from './donustur.ts'

interface BeklenenKart {
  hedefId: string
  sonuc: string
  deger: number | null
  degerMetni: string
}

interface Vaka {
  ad: string
  simdi: string
  beklenen: {
    zincir: number
    hak: number
    unvan: string
    kalkanKullanildi: boolean
    kartlar: BeklenenKart[]
  }
}

const dosya = JSON.parse(vakaMetni) as { veri: unknown; vakalar: Vaka[] }

describe('Android widget fixture eşdeğerliği (core tarafı)', () => {
  it('fixture yeterince çeşitli', () => {
    expect(dosya.vakalar.length).toBeGreaterThanOrEqual(4)
    expect(dosya.vakalar.some((v) => v.beklenen.kalkanKullanildi)).toBe(true)
    expect(dosya.vakalar.some((v) => v.beklenen.hak > 0)).toBe(true)
  })

  for (const vaka of dosya.vakalar) {
    it(`vaka: ${vaka.ad}`, () => {
      const girdi = apiVerisiniGirdiyeCevir(dosya.veri)
      const ozet = durumOzeti(girdi, new Date(vaka.simdi))
      expect(ozet.zincir.uzunluk).toBe(vaka.beklenen.zincir)
      expect(ozet.zincir.hak).toBe(vaka.beklenen.hak)
      expect(ozet.zincir.unvan).toBe(vaka.beklenen.unvan)
      expect(ozet.kalkanNotu !== null).toBe(vaka.beklenen.kalkanKullanildi)

      const kartlar = ozet.gunlukKartlar.filter((k) => k.arkaplandaGoster)
      expect(kartlar.map((k) => k.hedefId)).toEqual(vaka.beklenen.kartlar.map((k) => k.hedefId))
      for (const [i, beklenen] of vaka.beklenen.kartlar.entries()) {
        const kart = kartlar[i]
        expect(kart?.sonuc).toBe(beklenen.sonuc)
        expect(kart?.deger ?? null).toBe(beklenen.deger)
        expect(
          kartDegeriBicimlendir({
            deger: kart?.deger,
            sureMs: kart?.sureMs,
            birim: kart?.birim ?? '',
            yon: kart?.yon ?? 'en_az',
            tamEsik: kart?.tamEsik ?? 0,
            bronzEsik: kart?.bronzEsik ?? null,
          }),
        ).toBe(beklenen.degerMetni)
      }
    })
  }
})
