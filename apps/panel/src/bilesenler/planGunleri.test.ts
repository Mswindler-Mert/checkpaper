import { gunAnahtariYap, sonTarihYap, type Ders, type Gorev } from '@checkpaper/core'
import { expect, it } from 'vitest'

import { planGunleri } from './planGunleri.ts'

const TZ = 'Europe/Istanbul'
const g = gunAnahtariYap
const an = (gun: string, saat: string) => sonTarihYap(g(gun), saat, TZ)
const ders = (ad: string, tarihMs: number | null): Ders => ({
  id: ad,
  ad,
  kod: ad,
  tur: 'sinav',
  kapsamBelli: true,
  tarihMs,
  konular: [],
})
const gorev = (baslik: string, alanlar: Partial<Gorev> = {}): Gorev => ({
  id: baslik,
  baslik,
  isAdi: '',
  aciklama: '',
  gun: null,
  hafta: null,
  sonTarihMs: null,
  tahminiDk: null,
  zorluk: null,
  tekrar: null,
  yapildiMs: null,
  olusturulduMs: 0,
  ...alanlar,
})

it('her iş tek yerde durur; sınavlar günlerine yerleşir, hafta sonundan ötesi de görünür', () => {
  const gorevler = [
    gorev('dün', { gun: g('2027-01-01') }),
    gorev('bugün', { gun: g('2027-01-02') }),
    gorev('bitti', { gun: g('2027-01-02'), yapildiMs: an('2027-01-02', '10:00') }),
    gorev('salı', { gun: g('2027-01-05') }),
    gorev('teslim', { sonTarihMs: an('2027-01-06', '18:00') }),
    gorev('haftalık', { hafta: g('2026-12-28') }),
    gorev('uzak', { gun: g('2027-01-20') }),
    gorev('belirsiz'),
  ]
  const plan = planGunleri(
    gorevler,
    [
      ders('B', an('2027-01-05', '15:00')),
      ders('A', an('2027-01-05', '09:00')),
      ders('Gece', an('2027-01-08', '01:00')),
      ders('Uzak', an('2027-01-12', '10:00')),
      ders('Tarihsiz', null),
    ],
    g('2027-01-02'),
    new Date(an('2027-01-02', '12:00')),
    { gunBaslangici: '04:00', saatDilimi: TZ },
  )
  const ad = (liste: readonly Gorev[]) => liste.map((x) => x.baslik)
  expect(
    plan.gunler.map((x) => [x.gun, x.dersler.map((d) => d.ad).join(), ad(x.gorevler).join()]),
  ).toEqual([
    ['2027-01-02', '', 'bugün'],
    ['2027-01-05', 'A,B', 'salı'],
    ['2027-01-06', '', 'teslim'],
    ['2027-01-07', 'Gece', ''],
  ])
  expect(ad(plan.geciken)).toEqual(['dün'])
  expect(ad(plan.hafta)).toEqual(['haftalık'])
  expect(ad(plan.sonra).sort()).toEqual(['belirsiz', 'uzak'])
  expect(ad(plan.biten)).toEqual(['bitti'])
})

it('hafta ve sonra gruplarındaki bitmiş görevler de tek yerde, en son biten üstte görünür', () => {
  const gorevler = [
    gorev('eski', { gun: g('2026-12-20'), yapildiMs: an('2026-12-20', '10:00') }),
    gorev('bugün-biten', { gun: g('2027-01-02'), yapildiMs: an('2027-01-02', '11:00') }),
    gorev('hafta-biten', { hafta: g('2026-12-28'), yapildiMs: an('2027-01-02', '13:00') }),
    gorev('ileri-gun-biten', { gun: g('2027-01-03'), yapildiMs: an('2027-01-02', '09:00') }),
    gorev('sonra-biten', { gun: g('2027-01-20'), yapildiMs: an('2027-01-02', '15:00') }),
    gorev('belirsiz-biten', { yapildiMs: an('2027-01-02', '12:00') }),
    gorev('açık', { gun: g('2027-01-03') }),
  ]
  const plan = planGunleri(gorevler, [], g('2027-01-02'), new Date(an('2027-01-02', '16:00')), {
    gunBaslangici: '04:00',
    saatDilimi: TZ,
  })
  const ad = (liste: readonly Gorev[]) => liste.map((x) => x.baslik)
  expect(ad(plan.biten)).toEqual([
    'sonra-biten',
    'hafta-biten',
    'belirsiz-biten',
    'bugün-biten',
    'ileri-gun-biten',
    'eski',
  ])
  const diger = [
    ...plan.geciken,
    ...plan.gunler.flatMap((x) => x.gorevler),
    ...plan.hafta,
    ...plan.sonra,
  ]
  expect(ad(diger)).toEqual(['açık'])
})
