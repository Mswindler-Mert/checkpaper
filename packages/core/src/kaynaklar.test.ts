import { describe, expect, it } from 'vitest'

import { gunAnahtariYap } from './gun.ts'
import {
  chessComAyAnahtarlari,
  chessComGunlukSatirlari,
  hevyGunlukSatirlari,
  senkronPenceresi,
} from './kaynaklar.ts'
import { VARSAYILAN_AYARLAR } from './tipler.ts'

const g = (tarih: string) => gunAnahtariYap(tarih)
const sn = (iso: string) => Math.floor(new Date(iso).getTime() / 1000)

describe('senkronPenceresi', () => {
  it('bugünün mantıksal gününe ve geriGun sayısına göre pencere kurar (04:00 sınırı)', () => {
    // 2026-12-14 02:00 İstanbul (= 23:00 UTC 13 Aralık) hâlâ 13 Aralık mantıksal günüdür.
    const p = senkronPenceresi(new Date('2026-12-13T23:00:00Z'), VARSAYILAN_AYARLAR, 3)
    expect(p.son).toBe(g('2026-12-13'))
    expect(p.ilk).toBe(g('2026-12-11'))
    // 11 Aralık 04:00 İstanbul = 01:00 UTC
    expect(new Date(p.baslangicMs).toISOString()).toBe('2026-12-11T01:00:00.000Z')
    expect(new Date(p.bitisMs).toISOString()).toBe('2026-12-14T01:00:00.000Z')
  })

  it('geçersiz geriGun değerlerini reddeder', () => {
    for (const deger of [0, -1, 36, 1.5, Number.NaN]) {
      expect(() => senkronPenceresi(new Date(), VARSAYILAN_AYARLAR, deger)).toThrow(RangeError)
    }
  })
})

describe('hevyGunlukSatirlari', () => {
  const pencere = senkronPenceresi(new Date('2026-12-14T09:00:00Z'), VARSAYILAN_AYARLAR, 3)

  it('günlük sayıyı ve başlıktan tür metriklerini yazar', () => {
    const satirlar = hevyGunlukSatirlari(
      [
        { id: 'a', title: 'Push 1', start_time: '2026-12-13T10:00:00Z' },
        { id: 'b', title: 'Pull A', start_time: '2026-12-12T10:00:00Z' },
        { id: 'c', title: 'Upper', start_time: '2026-12-12T16:00:00Z' },
      ],
      VARSAYILAN_AYARLAR,
      pencere,
    )
    expect(satirlar).toEqual([
      { tarih: g('2026-12-12'), metrik: 'antrenman_pull', deger: 1 },
      { tarih: g('2026-12-12'), metrik: 'antrenman_sayisi', deger: 2 },
      { tarih: g('2026-12-13'), metrik: 'antrenman_push', deger: 1 },
      { tarih: g('2026-12-13'), metrik: 'antrenman_sayisi', deger: 1 },
    ])
  })

  it('04:00 sınırından önceki antrenmanı önceki mantıksal güne yazar', () => {
    const satirlar = hevyGunlukSatirlari(
      // 14 Aralık 01:30 İstanbul = 13 Aralık 22:30 UTC → mantıksal gün 13 Aralık
      [{ id: 'a', title: 'Bacak', start_time: '2026-12-13T22:30:00Z' }],
      VARSAYILAN_AYARLAR,
      pencere,
    )
    expect(satirlar.every((s) => s.tarih === g('2026-12-13'))).toBe(true)
    expect(satirlar.map((s) => s.metrik)).toEqual(['antrenman_bacak', 'antrenman_sayisi'])
  })

  it('aynı id tekrarını, pencere dışını ve geçersiz tarihi atlar', () => {
    const satirlar = hevyGunlukSatirlari(
      [
        { id: 'a', title: 'Push', start_time: '2026-12-13T10:00:00Z' },
        { id: 'a', title: 'Push', start_time: '2026-12-13T10:00:00Z' },
        { id: 'eski', title: 'Push', start_time: '2026-12-01T10:00:00Z' },
        { id: 'bozuk', title: 'Push', start_time: 'dün' },
        { id: 'bos', title: 'Push', start_time: null },
      ],
      VARSAYILAN_AYARLAR,
      pencere,
    )
    expect(satirlar).toEqual([
      { tarih: g('2026-12-13'), metrik: 'antrenman_push', deger: 1 },
      { tarih: g('2026-12-13'), metrik: 'antrenman_sayisi', deger: 1 },
    ])
  })

  it('boş girdide boş dizi döner', () => {
    expect(hevyGunlukSatirlari([], VARSAYILAN_AYARLAR, pencere)).toEqual([])
  })
})

describe('chessComAyAnahtarlari', () => {
  it('ay ortasında yalnızca cari ayı döndürür', () => {
    const p = senkronPenceresi(new Date('2026-12-15T09:00:00Z'), VARSAYILAN_AYARLAR, 3)
    expect(chessComAyAnahtarlari(p)).toEqual([{ yil: 2026, ay: 12 }])
  })

  it('ay başında önceki ay arşivini de kontrol eder', () => {
    const p = senkronPenceresi(new Date('2026-12-01T09:00:00Z'), VARSAYILAN_AYARLAR, 3)
    expect(chessComAyAnahtarlari(p)).toEqual([
      { yil: 2026, ay: 11 },
      { yil: 2026, ay: 12 },
    ])
  })

  it('1 Aralık 00:30 UTC gibi mantıksal olarak hâlâ 30 Kasım olan anda iki arşivi de içerir', () => {
    const p = senkronPenceresi(new Date('2026-12-01T00:30:00Z'), VARSAYILAN_AYARLAR, 1)
    expect(p.son).toBe(g('2026-11-30'))
    expect(chessComAyAnahtarlari(p)).toEqual([
      { yil: 2026, ay: 11 },
      { yil: 2026, ay: 12 },
    ])
  })

  it('yıl sınırını aşar', () => {
    const p = senkronPenceresi(new Date('2027-01-02T09:00:00Z'), VARSAYILAN_AYARLAR, 3)
    expect(chessComAyAnahtarlari(p)).toEqual([
      { yil: 2026, ay: 12 },
      { yil: 2027, ay: 1 },
    ])
  })
})

describe('chessComGunlukSatirlari', () => {
  const pencere = senkronPenceresi(new Date('2026-12-14T09:00:00Z'), VARSAYILAN_AYARLAR, 3)

  it('oyunları bitiş anına göre mantıksal güne sayar (UTC gece yarısı ve 04:00 sınırı)', () => {
    const satirlar = chessComGunlukSatirlari(
      [
        // 13 Aralık 23:30 UTC = 14 Aralık 02:30 İstanbul → mantıksal 13 Aralık
        { uuid: '1', end_time: sn('2026-12-13T23:30:00Z') },
        // 14 Aralık 00:30 UTC = 03:30 İstanbul → hâlâ 13 Aralık
        { uuid: '2', end_time: sn('2026-12-14T00:30:00Z') },
        // 14 Aralık 01:00 UTC = 04:00 İstanbul → 14 Aralık
        { uuid: '3', end_time: sn('2026-12-14T01:00:00Z') },
        { uuid: '4', end_time: sn('2026-12-12T12:00:00Z') },
      ],
      VARSAYILAN_AYARLAR,
      pencere,
    )
    expect(satirlar).toEqual([
      { tarih: g('2026-12-12'), metrik: 'satranc_oyun', deger: 1 },
      { tarih: g('2026-12-13'), metrik: 'satranc_oyun', deger: 2 },
      { tarih: g('2026-12-14'), metrik: 'satranc_oyun', deger: 1 },
    ])
  })

  it("ayın 1'inde önceki ay arşivindeki oyunu önceki mantıksal güne yazar, kaçırmaz", () => {
    const ayBasi = senkronPenceresi(new Date('2026-12-01T09:00:00Z'), VARSAYILAN_AYARLAR, 3)
    const satirlar = chessComGunlukSatirlari(
      [
        // Kasım arşivi: 30 Kasım 21:30 UTC (1 Aralık 00:30 İstanbul) → mantıksal 30 Kasım
        { uuid: 'k1', end_time: sn('2026-11-30T21:30:00Z') },
        // Aralık arşivi: 1 Aralık 00:30 UTC (03:30 İstanbul) → hâlâ 30 Kasım
        { uuid: 'a1', end_time: sn('2026-12-01T00:30:00Z') },
        // Aralık arşivi: 1 Aralık 02:00 UTC (05:00 İstanbul) → 1 Aralık
        { uuid: 'a2', end_time: sn('2026-12-01T02:00:00Z') },
      ],
      VARSAYILAN_AYARLAR,
      ayBasi,
    )
    expect(satirlar).toEqual([
      { tarih: g('2026-11-30'), metrik: 'satranc_oyun', deger: 2 },
      { tarih: g('2026-12-01'), metrik: 'satranc_oyun', deger: 1 },
    ])
  })

  it('aynı uuid/url tekrarını, pencere dışını ve geçersiz end_time değerini sayar değil', () => {
    const satirlar = chessComGunlukSatirlari(
      [
        { uuid: 'x', end_time: sn('2026-12-13T12:00:00Z') },
        { uuid: 'x', end_time: sn('2026-12-13T12:00:00Z') },
        { url: 'https://www.chess.com/game/live/1', end_time: sn('2026-12-13T13:00:00Z') },
        { url: 'https://www.chess.com/game/live/1', end_time: sn('2026-12-13T13:00:00Z') },
        { uuid: 'eski', end_time: sn('2026-11-01T12:00:00Z') },
        { uuid: 'bozuk', end_time: Number.NaN },
        { uuid: 'bos', end_time: null },
      ],
      VARSAYILAN_AYARLAR,
      pencere,
    )
    expect(satirlar).toEqual([{ tarih: g('2026-12-13'), metrik: 'satranc_oyun', deger: 2 }])
  })
})
