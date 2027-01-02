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
    expect(depo.oku()).toEqual({ acik: null, ortu: new Map(), hata: null })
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
    void depo.bitir()
    expect(sil).toHaveBeenCalledTimes(1)
    expect(depo.oku().acik).toBeNull()
    expect(depo.oku().ortu.has('a')).toBe(true)
    bitti()
    await Promise.resolve()
    await Promise.resolve()
    expect(depo.oku().ortu.has('a')).toBe(false)
  })

  it('yazma başarısızsa görev geri gelir ve hata tutulup kapatılabilir', async () => {
    const { depo, sureDol } = kur()
    depo.goster({
      metin: 'Rapor silindi',
      hataMetni: 'Rapor silinemedi',
      geriAl: () => {},
      kesinlestir: () => Promise.reject(new Error('ağ')),
      ortu: { id: 'a', durum: 'silindi' },
    })
    sureDol()
    await new Promise((c) => setTimeout(c, 0))
    expect(depo.oku().ortu.size).toBe(0)
    expect(depo.oku().hata?.metin).toBe('Rapor silinemedi')
    depo.hatayiKapat()
    expect(depo.oku().hata).toBeNull()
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

  it('sifirla bekleyen işi yazmadan zamanlayıcı, çubuk, örtü ve hatayı temizler', async () => {
    const { depo, sureDol } = kur()
    const yaz = vi.fn<() => Promise<void>>(async () => {})
    depo.goster({
      metin: 'Silindi',
      geriAl: () => {},
      kesinlestir: () => Promise.reject(new Error('ağ')),
      ortu: { id: 'x', durum: 'silindi' },
    })
    await depo.bitir()
    expect(depo.oku().hata).not.toBeNull()

    depo.goster({
      metin: 'Bitti',
      geriAl: () => {},
      kesinlestir: yaz,
      ortu: { id: 'a', durum: { bittiMs: 10 } },
    })
    depo.sifirla()
    expect(depo.oku()).toEqual({ acik: null, ortu: new Map(), hata: null })
    sureDol()
    expect(yaz).not.toHaveBeenCalled()
  })

  it('bitir bekleyen yazmanın bitmesini bekleyen Promise döndürür', async () => {
    const { depo } = kur()
    let coz = () => {}
    let tamam = false
    depo.goster({
      metin: 'Silindi',
      geriAl: () => {},
      kesinlestir: () =>
        new Promise<void>((r) => {
          coz = () => {
            tamam = true
            r()
          }
        }),
      ortu: { id: 'a', durum: 'silindi' },
    })
    const bekle = depo.bitir()
    expect(tamam).toBe(false)
    coz()
    await bekle
    expect(tamam).toBe(true)
    expect(depo.oku().ortu.size).toBe(0)
  })

  it('eski işin bitişi aynı id için sonradan konan örtüyü (silindi dahil) kaldırmaz', async () => {
    const { depo } = kur()
    let ilkBitti = () => {}
    let ikinciBitti = () => {}
    depo.goster({
      metin: '1',
      geriAl: () => {},
      kesinlestir: () => new Promise<void>((r) => (ilkBitti = r)),
      ortu: { id: 'a', durum: 'silindi' },
    })
    void depo.bitir()
    depo.goster({
      metin: '2',
      geriAl: () => {},
      kesinlestir: () => new Promise<void>((r) => (ikinciBitti = r)),
      ortu: { id: 'a', durum: 'silindi' },
    })
    ilkBitti()
    await Promise.resolve()
    await Promise.resolve()
    expect(depo.oku().ortu.get('a')).toBe('silindi')

    const bekle = depo.bitir()
    ikinciBitti()
    await bekle
    expect(depo.oku().ortu.has('a')).toBe(false)
  })

  it('bekleyen bitirme varken aynı görev silinirse bitirme sunucuya gönderilmez', async () => {
    const { depo } = kur()
    const bitirmeYaz = vi.fn<() => Promise<void>>(async () => {})
    const silmeYaz = vi.fn<() => Promise<void>>(async () => {})
    depo.goster({
      metin: 'Görev bitti',
      geriAl: () => {},
      kesinlestir: bitirmeYaz,
      ortu: { id: 'a', durum: { bittiMs: 100 } },
    })
    depo.goster({
      metin: 'Görev silindi',
      geriAl: () => {},
      kesinlestir: silmeYaz,
      ortu: { id: 'a', durum: 'silindi' },
    })
    expect(bitirmeYaz).not.toHaveBeenCalled()
    expect(depo.oku().ortu.get('a')).toBe('silindi')
    await depo.bitir()
    expect(bitirmeYaz).not.toHaveBeenCalled()
    expect(silmeYaz).toHaveBeenCalledTimes(1)
  })

  it('bekleyenBitirmeyiIptalEt yalnız eşleşen görevin bitirmesini iptal eder', () => {
    const { depo, sureDol } = kur()
    const yaz = vi.fn<() => Promise<void>>(async () => {})
    depo.goster({
      metin: 'A bitti',
      geriAl: () => {},
      kesinlestir: yaz,
      ortu: { id: 'a', durum: { bittiMs: 100 } },
    })
    expect(depo.bekleyenBitirmeyiIptalEt('b')).toBe(false)
    expect(depo.oku().ortu.has('a')).toBe(true)

    expect(depo.bekleyenBitirmeyiIptalEt('a')).toBe(true)
    expect(depo.oku().acik).toBeNull()
    expect(depo.oku().ortu.size).toBe(0)
    sureDol()
    expect(yaz).not.toHaveBeenCalled()
  })
})
