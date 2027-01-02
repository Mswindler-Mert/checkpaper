import { gunAnahtariYap, VARSAYILAN_AYARLAR, type Gorev, type GorevGirdisi } from '@checkpaper/core'
import { describe, expect, it, vi } from 'vitest'

import { geriAlDeposuYap } from './geriAlDeposu.ts'
import { geriAlinirIslemleriYap } from './useGeriAlinir.ts'

const GUN = gunAnahtariYap('2027-01-02')
const DUN = gunAnahtariYap('2027-01-01')

const gorev = (id: string, alanlar: Partial<Gorev> = {}): Gorev => ({
  id,
  baslik: `Görev ${id}`,
  isAdi: '',
  aciklama: '',
  gun: DUN,
  hafta: null,
  sonTarihMs: null,
  tahminiDk: null,
  zorluk: null,
  tekrar: null,
  yapildiMs: null,
  olusturulduMs: 0,
  ...alanlar,
})

function kur() {
  let sureli: (() => void) | null = null
  const depo = geriAlDeposuYap(
    (f) => {
      sureli = f
      return 1
    },
    () => {
      sureli = null
    },
  )
  const yapildiMutate = vi.fn<(g: { id: string; yapildi: boolean }) => void>()
  const yapildiMutateAsync = vi.fn<(g: { id: string; yapildi: boolean }) => Promise<void>>(
    async () => {},
  )
  const silMutateAsync = vi.fn<(id: string) => Promise<void>>(async () => {})
  const guncelleMutateAsync = vi.fn<(g: { id: string; girdi: GorevGirdisi }) => Promise<void>>(
    async () => {},
  )
  const tasimaHatasiAyarla = vi.fn<(hata: unknown) => void>()
  const islemler = geriAlinirIslemleriYap({
    depo,
    yapildiIsaretle: { mutate: yapildiMutate, mutateAsync: yapildiMutateAsync },
    sil: { mutateAsync: silMutateAsync },
    guncelle: { mutateAsync: guncelleMutateAsync },
    isaret: { kaydet: { mutate: vi.fn<() => void>() }, sil: { mutate: vi.fn<() => void>() } },
    tasimaHatasiAyarla,
    simdiMs: () => Date.parse('2027-01-02T12:00:00Z'),
  })
  return {
    depo,
    islemler,
    yapildiMutate,
    yapildiMutateAsync,
    silMutateAsync,
    guncelleMutateAsync,
    tasimaHatasiAyarla,
    sureDol: () => sureli?.(),
  }
}

describe('geriAlinirIslemleriYap', () => {
  it('bekleyen bitirme varken gorevBitir(gorev, false) sunucuya gitmez, başka görevi bozmaz', () => {
    const { depo, islemler, yapildiMutate, yapildiMutateAsync, sureDol } = kur()
    const tekrarli = gorev('a', { tekrar: 'gunluk' })
    const baska = gorev('b', { yapildiMs: 10 })

    islemler.gorevBitir(tekrarli, true)
    expect(depo.oku().ortu.has('a')).toBe(true)

    // Başka görevin tikini kaldırmak 'a'nın bekleyen işini iptal etmez.
    islemler.gorevBitir(baska, false)
    expect(yapildiMutate).toHaveBeenCalledWith({ id: 'b', yapildi: false })
    expect(depo.oku().ortu.has('a')).toBe(true)

    // Aynı görevin tikini kaldırmak bekleyen işi iptal eder ve sunucuya gitmez.
    yapildiMutate.mockClear()
    islemler.gorevBitir(tekrarli, false)
    expect(yapildiMutate).not.toHaveBeenCalled()
    expect(depo.oku().ortu.size).toBe(0)
    sureDol()
    expect(yapildiMutateAsync).not.toHaveBeenCalled()
  })

  it('geçici kimlikli görevlerde sunucuya istek göndermez', () => {
    const { islemler, yapildiMutate, silMutateAsync, guncelleMutateAsync, depo } = kur()
    const gecici = gorev('gecici:1')

    islemler.gorevBitir(gecici, true)
    islemler.gorevSil(gecici)
    islemler.gorevleriTasi([gecici], GUN, 'bugüne', VARSAYILAN_AYARLAR)

    expect(yapildiMutate).not.toHaveBeenCalled()
    expect(silMutateAsync).not.toHaveBeenCalled()
    expect(guncelleMutateAsync).not.toHaveBeenCalled()
    expect(depo.oku().acik).toBeNull()
  })

  it('gorevleriTasi ilk görevlerden biri hata verirse kullanıcıya iletir', async () => {
    const { islemler, guncelleMutateAsync, tasimaHatasiAyarla } = kur()
    const ilkHata = new Error('ilk görev hatası')
    guncelleMutateAsync
      .mockRejectedValueOnce(ilkHata)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined)

    islemler.gorevleriTasi([gorev('1'), gorev('2'), gorev('3')], GUN, 'bugüne', VARSAYILAN_AYARLAR)

    await Promise.resolve()
    await Promise.resolve()

    expect(guncelleMutateAsync).toHaveBeenCalledTimes(3)
    expect(tasimaHatasiAyarla).toHaveBeenLastCalledWith(ilkHata)
  })

  it('bekletilen bitirme ya da silme başarısız olursa depo kısa hata metnini tutar', async () => {
    const { depo, islemler, silMutateAsync, yapildiMutateAsync } = kur()
    yapildiMutateAsync.mockRejectedValueOnce(new Error('ağ'))
    islemler.gorevBitir(gorev('1', { baslik: 'Egzersiz', tekrar: 'gunluk' }), true)
    await depo.bitir()
    expect(depo.oku().hata?.metin).toBe('Egzersiz kaydedilemedi')

    silMutateAsync.mockRejectedValueOnce(new Error('ağ'))
    islemler.gorevSil(gorev('2', { baslik: 'Rapor' }))
    await depo.bitir()
    expect(depo.oku().hata?.metin).toBe('Rapor silinemedi')
  })
})
