import { gunAnahtariYap, type Gorev, type GorevGirdisi, type ManuelIsaret } from '@checkpaper/core'
import { MutationObserver, onlineManager, QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SORGU_ANAHTARLARI } from '../db/sorgular.ts'
import {
  geciciGorevMi,
  gorevMutasyonSecenekleri,
  isaretMutasyonSecenekleri,
} from './gorevMutasyonlari.ts'

const GUN = gunAnahtariYap('2027-01-02')

const girdi = (baslik: string): GorevGirdisi => ({
  baslik,
  isAdi: '',
  aciklama: '',
  gun: GUN,
  hafta: null,
  sonTarihMs: null,
  tahminiDk: null,
  zorluk: null,
  tekrar: null,
})

const ornekGorev = (id: string, baslik = 'Rapor'): Gorev => ({
  id,
  ...girdi(baslik),
  yapildiMs: null,
  olusturulduMs: 0,
})

function gecikmeli() {
  let coz = () => {}
  let reddet: (hata: Error) => void = () => {}
  const promise = new Promise<void>((r, j) => {
    coz = r
    reddet = j
  })
  return { promise, coz, reddet }
}

const tik = () => new Promise<void>((r) => setTimeout(r, 0))

afterEach(() => {
  onlineManager.setOnline(true)
})

describe('gorevMutasyonSecenekleri', () => {
  it('çevrimdışı olustur geçici kimlikle hemen ekler, bağlantı gelince yazar', async () => {
    onlineManager.setOnline(false)
    const queryClient = new QueryClient()
    queryClient.setQueryData<Gorev[]>(SORGU_ANAHTARLARI.gorevler, [])
    const gorevOlustur = vi.fn<() => Promise<void>>(async () => {})
    const yenileCasus = vi.spyOn(queryClient, 'invalidateQueries')

    const secenekler = gorevMutasyonSecenekleri(queryClient, {
      gorevOlustur,
      gorevGuncelle: async () => {},
      gorevYapildiIsaretle: async () => {},
      gorevSil: async () => {},
    })
    const gozlemci = new MutationObserver(queryClient, secenekler.olustur)
    const mutasyon = gozlemci.mutate(girdi('Çevrimdışı iş'))

    await tik()

    const liste = queryClient.getQueryData<Gorev[]>(SORGU_ANAHTARLARI.gorevler) ?? []
    expect(liste).toHaveLength(1)
    expect(liste[0]?.baslik).toBe('Çevrimdışı iş')
    expect(geciciGorevMi(liste[0]?.id ?? '')).toBe(true)
    expect(gorevOlustur).not.toHaveBeenCalled()

    onlineManager.setOnline(true)
    await queryClient.resumePausedMutations()
    await mutasyon

    expect(gorevOlustur).toHaveBeenCalledTimes(1)
    expect(yenileCasus).toHaveBeenCalledWith({ queryKey: SORGU_ANAHTARLARI.gorevler })
  })

  it('olustur hata verirse yalnızca başarısız geçici görevi geri alır', async () => {
    const queryClient = new QueryClient()
    queryClient.setQueryData<Gorev[]>(SORGU_ANAHTARLARI.gorevler, [ornekGorev('mevcut')])
    const secenekler = gorevMutasyonSecenekleri(queryClient, {
      gorevOlustur: async () => {
        throw new Error('sunucu hatası')
      },
      gorevGuncelle: async () => {},
      gorevYapildiIsaretle: async () => {},
      gorevSil: async () => {},
    })
    const gozlemci = new MutationObserver(queryClient, secenekler.olustur)
    await expect(gozlemci.mutate(girdi('Hatalı'))).rejects.toThrow('sunucu hatası')

    const liste = queryClient.getQueryData<Gorev[]>(SORGU_ANAHTARLARI.gorevler) ?? []
    expect(liste.map((g) => g.id)).toEqual(['mevcut'])
  })

  it('gorevler scope ile ileri/geri yazma sırayla gider, iyimser güncelleme gecikmez', async () => {
    const queryClient = new QueryClient()
    queryClient.setQueryData<Gorev[]>(SORGU_ANAHTARLARI.gorevler, [ornekGorev('g1')])
    const ilk = gecikmeli()
    const ikinci = gecikmeli()
    const cagrilar: boolean[] = []
    const gorevYapildiIsaretle = vi.fn<(id: string, yapildi: boolean) => Promise<void>>(
      (_id, yapildi) => {
        cagrilar.push(yapildi)
        return cagrilar.length === 1 ? ilk.promise : ikinci.promise
      },
    )

    const secenekler = gorevMutasyonSecenekleri(queryClient, {
      gorevOlustur: async () => {},
      gorevGuncelle: async () => {},
      gorevYapildiIsaretle,
      gorevSil: async () => {},
    })
    const g1 = new MutationObserver(queryClient, secenekler.yapildiIsaretle)
    const g2 = new MutationObserver(queryClient, secenekler.yapildiIsaretle)
    const ilkGorev = () => queryClient.getQueryData<Gorev[]>(SORGU_ANAHTARLARI.gorevler)?.[0]

    const p1 = g1.mutate({ id: 'g1', yapildi: true })
    await tik()
    expect(ilkGorev()?.yapildiMs).not.toBeNull()
    expect(cagrilar).toEqual([true])

    const p2 = g2.mutate({ id: 'g1', yapildi: false })
    await tik()
    // İkinci mutasyonun onMutate'i ilk istek bitmeden hemen çalışır; sunucu isteği sırayı bekler.
    expect(ilkGorev()?.yapildiMs).toBeNull()
    expect(cagrilar).toEqual([true])

    ilk.coz()
    await p1
    await tik()
    expect(cagrilar).toEqual([true, false])

    ikinci.coz()
    await p2
  })
})

describe('isaretMutasyonSecenekleri', () => {
  it('isaretler scope ile kaydet ve sil sırayla gider, iyimser güncelleme gecikmez', async () => {
    const queryClient = new QueryClient()
    queryClient.setQueryData<ManuelIsaret[]>(SORGU_ANAHTARLARI.isaretler, [])
    const ilk = gecikmeli()
    const ikinci = gecikmeli()
    const sira: string[] = []

    const secenekler = isaretMutasyonSecenekleri(queryClient, {
      manuelIsaretKaydet: () => {
        sira.push('kaydet')
        return ilk.promise
      },
      manuelIsaretSil: () => {
        sira.push('sil')
        return ikinci.promise
      },
    })
    const kaydetGozlemci = new MutationObserver(queryClient, secenekler.kaydet)
    const silGozlemci = new MutationObserver(queryClient, secenekler.sil)

    const p1 = kaydetGozlemci.mutate({ hedefId: 'h1', tarih: GUN, deger: 1 })
    await tik()
    expect(queryClient.getQueryData<ManuelIsaret[]>(SORGU_ANAHTARLARI.isaretler)).toHaveLength(1)
    expect(sira).toEqual(['kaydet'])

    const p2 = silGozlemci.mutate({ hedefId: 'h1', tarih: GUN })
    await tik()
    expect(queryClient.getQueryData<ManuelIsaret[]>(SORGU_ANAHTARLARI.isaretler)).toHaveLength(0)
    expect(sira).toEqual(['kaydet'])

    ilk.coz()
    await p1
    await tik()
    expect(sira).toEqual(['kaydet', 'sil'])

    ikinci.coz()
    await p2
  })
})
