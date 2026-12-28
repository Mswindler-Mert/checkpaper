import { afterEach, describe, expect, it, vi } from 'vitest'

describe('lively gorevleriGoster ayari', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('varsayilan olarak aciktir; false gonderilince kapanir ve tekrar acilabilir', async () => {
    // lively.ts yüklenirken window'a bağlanır; testler node ortamında koştuğu için sahtesi verilir.
    vi.stubGlobal('window', { location: { search: '' } })
    const { livelyAyarlariniAl, livelyAyarlariniDinle } = await import('./lively.ts')
    expect(livelyAyarlariniAl().gorevleriGoster).toBe(true)

    const gorulen: boolean[] = []
    const birak = livelyAyarlariniDinle((yeni) => gorulen.push(yeni.gorevleriGoster))
    try {
      window.livelyPropertyListener?.('gorevleriGoster', false)
      expect(livelyAyarlariniAl().gorevleriGoster).toBe(false)
      expect(gorulen).toEqual([false])

      window.livelyPropertyListener?.('gorevleriGoster', 'gecersiz')
      expect(livelyAyarlariniAl().gorevleriGoster).toBe(false)

      window.livelyPropertyListener?.('gorevleriGoster', true)
      expect(livelyAyarlariniAl().gorevleriGoster).toBe(true)
      expect(gorulen).toEqual([false, true])
    } finally {
      birak()
    }
  })
})
