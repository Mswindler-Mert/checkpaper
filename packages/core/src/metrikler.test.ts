import { describe, expect, it } from 'vitest'

import {
  BASLANGIC_HEDEF_SABLONLARI,
  METRIK_DESENI,
  METRIK_KAYITLARI,
  metrikBilgisi,
  metrikBirimEtiketi,
  oturumMetrikKurali,
} from './metrikler.ts'

describe('metrik kaydı ve başlangıç hedef şablonları', () => {
  it('tüm kayıtlı metrikler veritabanı regex kısıtına uyar ve tekildir', () => {
    const gorulen = new Set<string>()
    for (const kayit of METRIK_KAYITLARI) {
      expect(METRIK_DESENI.test(kayit.metrik)).toBe(true)
      expect(gorulen.has(kayit.metrik)).toBe(false)
      gorulen.add(kayit.metrik)
      expect(metrikBilgisi(kayit.metrik)).toEqual(kayit)
    }
    expect(metrikBilgisi('x_dk')?.oturumKurali).toEqual({
      kanonikUygulama: 'x.com',
      pencere: 'tam_gun',
    })
    expect(metrikBilgisi('tiktok_dk')?.oturumKurali).toEqual({
      kanonikUygulama: 'tiktok.com',
      pencere: 'tam_gun',
    })
    expect(metrikBilgisi('youtube_dk')?.oturumKurali).toEqual({
      kanonikUygulama: 'youtube.com',
      pencere: 'tam_gun',
    })
    expect(oturumMetrikKurali('sosyal_medya_dk')).toEqual({
      kategori: 'sosyal',
      pencere: 'tam_gun',
    })
    expect(metrikBirimEtiketi('sosyal_medya_dk')).toBe('dk')
  })

  it('bilinmeyen metrik için undefined ve varsayılan birim döndürür', () => {
    expect(metrikBilgisi('su_bardagi')).toBeUndefined()
    expect(metrikBirimEtiketi('su_bardagi')).toBe('birim')
    expect(metrikBirimEtiketi('adim')).toBe('adım')
  })

  it('6 başlangıç şablonu CLAUDE.md §11 eşikleri ve K3 seçim kuralıyla tutarlıdır', () => {
    expect(BASLANGIC_HEDEF_SABLONLARI).toHaveLength(6)

    const enAzlar = BASLANGIC_HEDEF_SABLONLARI.filter((s) => s.yon === 'en_az')
    const enCoklar = BASLANGIC_HEDEF_SABLONLARI.filter((s) => s.yon === 'en_cok')
    expect(enAzlar).toHaveLength(4)
    expect(enCoklar).toHaveLength(2)

    for (const sablon of enAzlar) {
      expect(metrikBilgisi(sablon.metrik)).toBeDefined()
      expect(sablon.bronzEsik).not.toBeNull()
      expect(Number(sablon.bronzEsik)).toBeLessThanOrEqual(sablon.tamEsik)
      expect(sablon.m1VarsayilanSecili).toBe(true)
    }

    for (const sablon of enCoklar) {
      expect(metrikBilgisi(sablon.metrik)).toBeDefined()
      expect(sablon.bronzEsik).not.toBeNull()
      expect(Number(sablon.bronzEsik)).toBeGreaterThanOrEqual(sablon.tamEsik)
      expect(sablon.m1VarsayilanSecili).toBe(false)
    }
  })
})
