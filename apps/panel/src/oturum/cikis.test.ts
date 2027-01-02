import { describe, expect, it, vi } from 'vitest'

import { oturumuGuvenliKapat } from './cikis.ts'

describe('oturumuGuvenliKapat', () => {
  it('önce bekleyen işi yazar, yazıcıyı durdurur, oturumu kapatır ve sonunda temizler', async () => {
    const sirasi: string[] = []
    await oturumuGuvenliKapat({
      bekleyeniBitir: async () => {
        sirasi.push('bitir')
      },
      yazmayiDurdur: () => {
        sirasi.push('yazmayiDurdur')
      },
      oturumuKapat: async (secenek) => {
        sirasi.push(secenek ? `signOut:${secenek.scope}` : 'signOut')
        return { error: null }
      },
      temizle: async () => {
        sirasi.push('temizle')
      },
    })
    expect(sirasi).toEqual(['bitir', 'yazmayiDurdur', 'signOut', 'temizle'])
  })

  it('global signOut hata döndürürse yerel oturumu siler', async () => {
    const oturumuKapat = vi
      .fn<(secenek?: { scope: 'local' }) => Promise<{ error: unknown }>>()
      .mockResolvedValueOnce({ error: new Error('ağ yok') })
      .mockResolvedValueOnce({ error: null })
    const temizle = vi.fn<() => Promise<void>>(async () => {})

    await oturumuGuvenliKapat({
      bekleyeniBitir: async () => {},
      yazmayiDurdur: () => {},
      oturumuKapat,
      temizle,
    })

    expect(oturumuKapat).toHaveBeenNthCalledWith(1)
    expect(oturumuKapat).toHaveBeenNthCalledWith(2, { scope: 'local' })
    expect(temizle).toHaveBeenCalledTimes(1)
  })

  it('global signOut fırlatırsa yerel oturumu siler ve temizler', async () => {
    const oturumuKapat = vi
      .fn<(secenek?: { scope: 'local' }) => Promise<{ error: unknown }>>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({ error: null })
    const temizle = vi.fn<() => Promise<void>>(async () => {})

    await oturumuGuvenliKapat({
      bekleyeniBitir: async () => {},
      yazmayiDurdur: () => {},
      oturumuKapat,
      temizle,
    })

    expect(oturumuKapat).toHaveBeenNthCalledWith(1)
    expect(oturumuKapat).toHaveBeenNthCalledWith(2, { scope: 'local' })
    expect(temizle).toHaveBeenCalledTimes(1)
  })

  it('bekleyen iş çok uzarsa süreyi aşıp çıkışı sürdürür', async () => {
    const oturumuKapat = vi.fn<() => Promise<{ error: unknown }>>(async () => ({ error: null }))
    await oturumuGuvenliKapat({
      bekleyeniBitir: () => new Promise<void>(() => {}),
      yazmayiDurdur: () => {},
      oturumuKapat,
      temizle: () => {},
      beklemeMs: 10,
    })
    expect(oturumuKapat).toHaveBeenCalledTimes(1)
  })
})
