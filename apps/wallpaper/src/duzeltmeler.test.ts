import type { Gorev, GunAnahtari } from '@checkpaper/core'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { GorevKutusu } from './bilesenler/GorevKutusu.tsx'
import { gorevOzetiAl, type GorevOzetiSonucu } from './veri/ozetOnbellek.ts'

const AYARLAR = { gunBaslangici: '04:00', saatDilimi: 'Europe/Istanbul' }
const BUGUN = '2026-05-01' as GunAnahtari

function gorev(ek: Partial<Gorev>): Gorev {
  return {
    id: 'g',
    baslik: 'Rapor',
    isAdi: '',
    gun: null,
    hafta: null,
    sonTarihMs: null,
    yapildiMs: null,
    olusturulduMs: 0,
    tahminiDk: null,
    zorluk: null,
    tekrar: null,
    ...ek,
  } as Gorev
}

describe('görev saati', () => {
  function cizim(sonTarih: string, geciken: boolean) {
    const satir = { gorev: gorev({ sonTarihMs: Date.parse(sonTarih) }), geciken }
    const ozet = { acik: [satir], bugunToplam: 1, bugunBiten: 0 } as unknown as GorevOzetiSonucu
    return renderToStaticMarkup(createElement(GorevKutusu, { ozet, bugun: BUGUN, ...AYARLAR }))
  }

  it('gece yarısından sonraki son tarihin saati o gece boyunca görünür', () => {
    expect(cizim('2026-05-02T00:30:00+03:00', false)).toContain('00:30')
  })

  it('başka güne ait son tarihin saati gizli kalır', () => {
    expect(cizim('2026-05-03T14:00:00+03:00', false)).not.toContain('14:00')
  })
})

describe('görev özeti önbelleği', () => {
  it('saat geri alınınca "gecikti" durumu yeniden hesaplanır', () => {
    const son = Date.parse('2026-05-01T14:00:00+03:00')
    const gorevler = [gorev({ sonTarihMs: son })]
    const al = (simdi: number) => gorevOzetiAl(gorevler, BUGUN, simdi, AYARLAR)
    expect(al(son + 60_000).acik[0]?.geciken).toBe(true)
    expect(al(son - 240_000).acik[0]?.geciken).toBe(false)
  })
})
