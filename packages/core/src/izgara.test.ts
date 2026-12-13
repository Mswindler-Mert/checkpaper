import { describe, expect, it } from 'vitest'

import { gunEkle, gunAnahtariYap, isoHaftaGunu, type GunAnahtari } from './gun.ts'
import { IZGARA_HAFTA_SAYISI, yillikIzgara } from './izgara.ts'
import type { Halka } from './tipler.ts'

const g = (tarih: string) => gunAnahtariYap(tarih)
const BUGUN = g('2026-12-16') // Çarşamba

function harita(satirlar: Array<[string, Halka]>): Map<GunAnahtari, Halka> {
  return new Map(satirlar.map(([gun, halka]) => [g(gun), halka]))
}

describe('yillikIzgara', () => {
  it('53 hafta sutunu, her sutunda pazartesiden baslayan 7 gun uretir', () => {
    const izgara = yillikIzgara(new Map(), BUGUN)
    expect(izgara.haftalar).toHaveLength(IZGARA_HAFTA_SAYISI)
    for (const hafta of izgara.haftalar) {
      expect(hafta).toHaveLength(7)
      expect(isoHaftaGunu(hafta[0]!.gun)).toBe(1)
      expect(isoHaftaGunu(hafta[6]!.gun)).toBe(7)
    }
    // Son sutun bugunun haftasi; ilk sutun 52 hafta once.
    expect(izgara.haftalar.at(-1)![0]!.gun).toBe(g('2026-12-14'))
    expect(izgara.haftalar[0]![0]!.gun).toBe(g('2025-12-15'))
  })

  it('gun durumlarini gorunur durumlara cevirir', () => {
    const izgara = yillikIzgara(
      harita([
        ['2026-12-10', 'tam'],
        ['2026-12-11', 'bronz'],
        ['2026-12-12', 'kalkan'],
        ['2026-12-13', 'yok'],
        ['2026-12-14', 'notr'],
        ['2026-12-15', 'tam'],
        ['2026-12-16', 'yok'],
      ]),
      BUGUN,
    )
    const durum = (tarih: string) => izgara.haftalar.flat().find((d) => d.gun === g(tarih))?.durum
    expect(durum('2026-12-10')).toBe('tam')
    expect(durum('2026-12-11')).toBe('bronz')
    expect(durum('2026-12-12')).toBe('kalkan')
    expect(durum('2026-12-13')).toBe('eksik')
    expect(durum('2026-12-14')).toBe('notr')
    expect(durum('2026-12-16')).toBe('suruyor') // bugun halkasiz = kapanmamis
    expect(durum('2026-12-17')).toBe('gelecek')
    expect(durum('2026-12-20')).toBe('gelecek')
    expect(durum('2026-12-09')).toBe('once') // haritada yok = ilk hedeften once
  })

  it('bugun halkaliysa suruyor degil halka durumunu gosterir', () => {
    const izgara = yillikIzgara(harita([['2026-12-16', 'tam']]), BUGUN)
    expect(izgara.haftalar.at(-1)![2]!.durum).toBe('tam')
  })

  it('sayilari yalnizca kapanmis halka durumlari icin toplar', () => {
    const izgara = yillikIzgara(
      harita([
        ['2026-12-10', 'tam'],
        ['2026-12-11', 'tam'],
        ['2026-12-12', 'bronz'],
        ['2026-12-13', 'yok'],
        ['2026-12-14', 'kalkan'],
        ['2026-12-15', 'notr'],
        ['2026-12-16', 'yok'],
      ]),
      BUGUN,
    )
    expect(izgara.sayilar).toEqual({ tam: 2, bronz: 1, kalkan: 1, eksik: 1, notr: 1 })
  })

  it('ay etiketlerini ay degisen sutunlara koyar ve ust uste bindirmez', () => {
    const izgara = yillikIzgara(new Map(), BUGUN)
    const etiketler = izgara.ayEtiketleri
    expect(etiketler[0]?.sutun).toBeGreaterThanOrEqual(0)
    for (let i = 1; i < etiketler.length; i++) {
      expect(etiketler[i]!.sutun - etiketler[i - 1]!.sutun).toBeGreaterThanOrEqual(3)
      expect(etiketler[i]!.ay).not.toBe(etiketler[i - 1]!.ay)
    }
    expect(etiketler.at(-1)!.ay).toBe(12)
    // 13 ay degil, 12 ay (+ ilk yil basi) etiketi: asgari 12, azami 13
    expect(etiketler.length).toBeGreaterThanOrEqual(12)
    expect(etiketler.length).toBeLessThanOrEqual(13)
  })

  it('haftaSayisi ozellestirilebilir ve en az 1 hafta uretir', () => {
    expect(yillikIzgara(new Map(), BUGUN, 4).haftalar).toHaveLength(4)
    expect(yillikIzgara(new Map(), BUGUN, 0).haftalar).toHaveLength(1)
    const son = yillikIzgara(new Map(), BUGUN, 1).haftalar[0]!
    expect(son[0]!.gun).toBe(g('2026-12-14'))
    expect(son[6]!.gun).toBe(gunEkle(g('2026-12-14'), 6))
  })
})
