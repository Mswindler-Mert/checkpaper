import { describe, expect, it } from 'vitest'

import { derslerOzeti, type Ders, type DersKonusu } from './ders.ts'

const TZ = 'Europe/Istanbul'
const SIMDI = Date.parse('2027-01-01T14:00:00+03:00')
const zaman = (s: string) => Date.parse(`2027-01-${s}:00+03:00`)

function konu(kod: string, tahminiDk: number | null, durum: DersKonusu['durum'] = 'baslamadi') {
  return { id: kod, kod, ad: kod, sira: Number(kod.slice(1)), tahminiDk, durum, zayif: false }
}
function ders(kod: string, tarih: string | null, konular: DersKonusu[], ek: Partial<Ders> = {}) {
  return {
    id: kod,
    kod,
    ad: kod,
    tur: 'sinav' as const,
    tarihMs: tarih === null ? null : zaman(tarih),
    kapsamBelli: true,
    konular,
    ...ek,
  }
}
const ozet = (dersler: Ders[], kapasite?: number, simdi = SIMDI) =>
  derslerOzeti(dersler, simdi, TZ, kapasite)

describe('ders özeti', () => {
  it('kalan süre: biten 0, anlatılan yarım, başlanmayan tam; yalnız biten konu sayılır', () => {
    const o = ozet([
      ders('a', '04T13:00', [konu('k1', 60, 'bitti'), konu('k2', 90, 'anlatildi'), konu('k3', 30)]),
    ]).aktif[0]!
    expect(o.kalanDk).toBe(75)
    expect([o.bitenKonu, o.konuSayisi, o.ortalamaDk, o.kalanGun]).toEqual([1, 3, 60, 3])
    expect(o.oran).toBeCloseTo(105 / 180)
  })

  it('sıradakiler: önce yarım kalan, sonra sıra', () => {
    const o = ozet([ders('a', null, [konu('k3', 10), konu('k1', 10), konu('k2', 10, 'anlatildi')])])
      .aktif[0]!
    expect(o.siradakiler.map((s) => s.konu.kod)).toEqual(['k2', 'k1', 'k3'])
  })

  it('süresi boş konu dersin ortalamasını, hiç süre yoksa 60 dakikayı alır', () => {
    const [a, b] = ozet([
      ders('a', null, [konu('k1', 30), konu('k2', 90), konu('k3', null)]),
      ders('b', null, [konu('k1', null)]),
    ]).aktif
    expect([a!.kalanDk, a!.tahminiEksik]).toEqual([180, true])
    expect(b!.kalanDk).toBe(60)
  })

  it('konu listesi yoksa 0 saat değil, belirsizdir', () => {
    const o = ozet([ders('a', '08T11:00', [], { kapsamBelli: false })])
    expect(o.aktif[0]!.kalanDk).toBeNull()
    expect([o.belirsizSayisi, o.toplamKalanDk, o.simdiCalis]).toEqual([1, 0, null])
  })

  it('aynı gündeki iki sınavın kalanı birlikte hesaplanır; takvim günü esastır', () => {
    const o = ozet([
      ders('b', '04T13:00', [konu('k1', 120)]),
      ders('a', '04T09:00', [konu('k1', 60)]),
      ders('c', '06T11:00', [konu('k1', 600)]),
    ])
    expect(o.aktif.map((x) => x.ders.kod)).toEqual(['a', 'b', 'c'])
    expect(o.ilkGun).toMatchObject({ dersSayisi: 2, kalanDk: 180, kalanGun: 3 })
  })

  it('günde gereken, en sıkışık tarihe göredir', () => {
    // 2 Ocak 14:00'e 1 gün: 300 dk. Son tarihe düz bölünse (10 gün, 400 dk) 40 dk çıkardı.
    const dersler = [
      ders('a', '02T14:00', [konu('k1', 300)]),
      ders('b', '11T14:00', [konu('k1', 100)]),
    ]
    expect(ozet(dersler).gundeGerekenDk).toBe(300)
    expect(ozet(dersler, 400).tempo).toBe('yetisiyor')
    expect(ozet(dersler, 300).tempo).toBe('sikisik')
    expect(ozet(dersler, 299).tempo).toBe('yetismiyor')
  })

  it('tarihsiz ders toplama girer, günlük tempoyu etkilemez ve sona düşer', () => {
    const o = ozet([ders('a', null, [konu('k1', 500)]), ders('z', '03T14:00', [konu('k1', 100)])])
    expect(o.aktif.map((x) => x.ders.kod)).toEqual(['z', 'a'])
    expect([o.toplamKalanDk, o.gundeGerekenDk]).toEqual([600, 50])
  })

  it('geçen sınav aktiften düşer, kalan dersin rengi değişmez', () => {
    const dersler = [
      ders('a', '04T09:00', [konu('k1', 60)]),
      ders('b', '06T09:00', [konu('k1', 60)]),
    ]
    const sonra = ozet(dersler, undefined, zaman('04T09:00'))
    expect(sonra.gecmis.map((x) => x.ders.kod)).toEqual(['a'])
    expect(sonra.aktif.map((x) => [x.ders.kod, x.renkSirasi])).toEqual([['b', 1]])
  })

  it('şimdi çalış: en yakın günde kalanı en çok olan ders; o gün bittiyse sonraki', () => {
    const a = ders('a', '04T09:00', [konu('k1', 60)])
    const b = ders('b', '04T13:00', [konu('k1', 90, 'anlatildi'), konu('k2', 90)])
    const c = ders('c', '06T09:00', [konu('k1', 999)])
    expect(ozet([a, b, c]).simdiCalis).toMatchObject({ ders: { kod: 'b' }, kalanDk: 45 })
    const bitmis = (d: Ders) => ({
      ...d,
      konular: d.konular.map((k) => ({ ...k, durum: 'bitti' as const })),
    })
    expect(ozet([bitmis(a), bitmis(b), c]).simdiCalis?.ders.kod).toBe('c')
    expect(ozet([bitmis(a)]).simdiCalis).toBeNull()
  })

  it('sınava dakikalar kala günlük süre sonsuza gitmez; ders yoksa boş özet', () => {
    const o = ozet([ders('a', '01T14:01', [konu('k1', 60)])])
    expect(o.gundeGerekenDk).toBe(240)
    expect(ozet([])).toMatchObject({ aktif: [], ilkGun: null, gundeGerekenDk: 0, simdiCalis: null })
  })
})
