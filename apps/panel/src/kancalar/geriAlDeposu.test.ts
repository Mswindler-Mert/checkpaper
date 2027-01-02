import { describe, expect, it, vi } from 'vitest'

import { GERI_AL_MS, geriAlDeposuYap } from './geriAlDeposu.ts'

function kur() {
  let is: (() => void) | null = null
  const depo = geriAlDeposuYap(
    (f, ms) => {
      expect(ms).toBe(GERI_AL_MS)
      is = f
      return 1
    },
    () => {
      is = null
    },
  )
  return { depo, sureDol: () => is?.() }
}

describe('geri al deposu', () => {
  it('geri alınan silme hiç yazılmaz ve görev yerine döner', () => {
    const { depo, sureDol } = kur()
    const sil = vi.fn<() => Promise<void>>(async () => {})
    depo.goster({
      metin: 'Silindi',
      geriAl: () => {},
      kesinlestir: sil,
      ortu: { id: 'a', durum: 'silindi' },
    })
    expect(depo.oku().ortu.get('a')).toBe('silindi')
    depo.geriAl()
    expect(depo.oku()).toEqual({ acik: null, ortu: new Map() })
    sureDol()
    expect(sil).not.toHaveBeenCalled()
  })

  it('süre dolunca bir kez yazar, örtü yazma bitene kadar kalır', async () => {
    const { depo, sureDol } = kur()
    let bitti = () => {}
    const sil = vi.fn<() => Promise<void>>(() => new Promise<void>((c) => (bitti = c)))
    depo.goster({
      metin: 'Silindi',
      geriAl: () => {},
      kesinlestir: sil,
      ortu: { id: 'a', durum: 'silindi' },
    })
    sureDol()
    depo.bitir()
    expect(sil).toHaveBeenCalledTimes(1)
    expect(depo.oku().acik).toBeNull()
    expect(depo.oku().ortu.has('a')).toBe(true)
    bitti()
    await Promise.resolve()
    await Promise.resolve()
    expect(depo.oku().ortu.has('a')).toBe(false)
  })

  it('yazma başarısızsa görev geri gelir', async () => {
    const { depo, sureDol } = kur()
    depo.goster({
      metin: 'Silindi',
      geriAl: () => {},
      kesinlestir: () => Promise.reject(new Error('ağ')),
      ortu: { id: 'a', durum: 'silindi' },
    })
    sureDol()
    await new Promise((c) => setTimeout(c, 0))
    expect(depo.oku().ortu.size).toBe(0)
  })

  it('yeni iş gelince önceki bekletilen iş yazılır, geri al yalnız sonuncuya işler', () => {
    const { depo } = kur()
    const birinci = vi.fn<() => Promise<void>>(async () => {})
    const geri = vi.fn<() => void>()
    depo.goster({
      metin: '1',
      geriAl: () => {},
      kesinlestir: birinci,
      ortu: { id: 'a', durum: { bittiMs: 1 } },
    })
    depo.goster({ metin: '2', geriAl: geri })
    expect(birinci).toHaveBeenCalledTimes(1)
    expect(depo.oku().acik?.metin).toBe('2')
    depo.geriAl()
    expect(geri).toHaveBeenCalledTimes(1)
  })
})
