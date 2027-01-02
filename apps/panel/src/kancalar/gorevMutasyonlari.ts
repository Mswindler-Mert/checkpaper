import type { Gorev, GorevGirdisi, GunAnahtari, ManuelIsaret } from '@checkpaper/core'
import type { QueryClient, UseMutationOptions } from '@tanstack/react-query'

import type { ManuelIsaretGirdisi } from '../db/mutasyonlar.ts'
import { SORGU_ANAHTARLARI } from '../db/sorgular.ts'

const GECICI_ONEK = 'gecici:'
let geciciSayac = 0

export const GOREV_KAPSAMI = { id: 'gorevler' } as const
export const ISARET_KAPSAMI = { id: 'isaretler' } as const

/** Henüz sunucudan gerçek kimlik almamış (iyimser eklenmiş) görev mi? */
export function geciciGorevMi(id: string): boolean {
  return id.startsWith(GECICI_ONEK)
}

function kapsamdaBekleyen(queryClient: QueryClient, kapsamId: string): number {
  return queryClient
    .getMutationCache()
    .findAll({ status: 'pending' })
    .filter((m) => m.options.scope?.id === kapsamId).length
}

export interface GorevYazmaIslemleri {
  gorevOlustur: (girdi: GorevGirdisi) => Promise<void>
  gorevGuncelle: (id: string, girdi: GorevGirdisi) => Promise<void>
  gorevYapildiIsaretle: (id: string, yapildi: boolean) => Promise<void>
  gorevSil: (id: string) => Promise<void>
}

interface OlusturBaglam {
  geciciId: string
}

interface TekGorevBaglam {
  oncekiGorev: Gorev | undefined
}

interface SilmeBaglam {
  silinen: Gorev | undefined
  indeks: number
}

/**
 * Görev mutasyon seçenekleri. Aynı `scope` ile ileri/geri yazmalar sırayla gider; TanStack Query'de
 * `onMutate` scope beklemesinden önce çalıştığı için iyimser güncelleme gecikmez.
 */
export function gorevMutasyonSecenekleri(queryClient: QueryClient, islemler: GorevYazmaIslemleri) {
  const anahtar = SORGU_ANAHTARLARI.gorevler
  const yenile = () =>
    kapsamdaBekleyen(queryClient, GOREV_KAPSAMI.id) <= 1
      ? queryClient.invalidateQueries({ queryKey: anahtar })
      : undefined

  const olustur: UseMutationOptions<void, unknown, GorevGirdisi, OlusturBaglam> = {
    scope: GOREV_KAPSAMI,
    mutationFn: islemler.gorevOlustur,
    onMutate: async (girdi) => {
      await queryClient.cancelQueries({ queryKey: anahtar })
      const geciciId = `${GECICI_ONEK}${++geciciSayac}`
      const yeni: Gorev = {
        id: geciciId,
        baslik: girdi.baslik.trim(),
        isAdi: girdi.isAdi.trim(),
        aciklama: girdi.aciklama.trim(),
        gun: girdi.gun,
        hafta: girdi.hafta,
        sonTarihMs: girdi.sonTarihMs,
        tahminiDk: girdi.tahminiDk,
        zorluk: girdi.zorluk,
        tekrar: girdi.tekrar,
        yapildiMs: null,
        olusturulduMs: Date.now(),
      }
      queryClient.setQueryData<Gorev[]>(anahtar, (liste = []) => [...liste, yeni])
      return { geciciId }
    },
    onError: (_hata, _girdi, baglam) => {
      if (!baglam) return
      queryClient.setQueryData<Gorev[]>(anahtar, (liste) =>
        liste?.filter((g) => g.id !== baglam.geciciId),
      )
    },
    onSettled: yenile,
  }

  const guncelle: UseMutationOptions<
    void,
    unknown,
    { id: string; girdi: GorevGirdisi },
    TekGorevBaglam
  > = {
    scope: GOREV_KAPSAMI,
    mutationFn: ({ id, girdi }) => islemler.gorevGuncelle(id, girdi),
    onMutate: async ({ id, girdi }) => {
      await queryClient.cancelQueries({ queryKey: anahtar })
      const oncekiGorev = queryClient.getQueryData<Gorev[]>(anahtar)?.find((g) => g.id === id)
      queryClient.setQueryData<Gorev[]>(anahtar, (liste = []) =>
        liste.map((g) => (g.id === id ? { ...g, ...girdi } : g)),
      )
      return { oncekiGorev }
    },
    onError: (_hata, { id }, baglam) => {
      const oncekiGorev = baglam?.oncekiGorev
      if (!oncekiGorev) return
      queryClient.setQueryData<Gorev[]>(anahtar, (liste) =>
        liste?.map((g) => (g.id === id ? oncekiGorev : g)),
      )
    },
    onSettled: yenile,
  }

  const yapildiIsaretle: UseMutationOptions<
    void,
    unknown,
    { id: string; yapildi: boolean },
    TekGorevBaglam
  > = {
    scope: GOREV_KAPSAMI,
    mutationFn: ({ id, yapildi }) => islemler.gorevYapildiIsaretle(id, yapildi),
    onMutate: async ({ id, yapildi }) => {
      await queryClient.cancelQueries({ queryKey: anahtar })
      const oncekiGorev = queryClient.getQueryData<Gorev[]>(anahtar)?.find((g) => g.id === id)
      queryClient.setQueryData<Gorev[]>(anahtar, (liste = []) =>
        liste.map((g) =>
          g.id === id
            ? { ...g, yapildiMs: yapildi ? Date.now() : null, tekrar: yapildi ? null : g.tekrar }
            : g,
        ),
      )
      return { oncekiGorev }
    },
    onError: (_hata, { id }, baglam) => {
      const oncekiGorev = baglam?.oncekiGorev
      if (!oncekiGorev) return
      queryClient.setQueryData<Gorev[]>(anahtar, (liste) =>
        liste?.map((g) => (g.id === id ? oncekiGorev : g)),
      )
    },
    onSettled: yenile,
  }

  const sil: UseMutationOptions<void, unknown, string, SilmeBaglam> = {
    scope: GOREV_KAPSAMI,
    mutationFn: islemler.gorevSil,
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: anahtar })
      const liste = queryClient.getQueryData<Gorev[]>(anahtar)
      const indeks = liste?.findIndex((g) => g.id === id) ?? -1
      const silinen = indeks >= 0 ? liste?.[indeks] : undefined
      queryClient.setQueryData<Gorev[]>(anahtar, (mevcut = []) => mevcut.filter((g) => g.id !== id))
      return { silinen, indeks }
    },
    onError: (_hata, id, baglam) => {
      const silinen = baglam?.silinen
      if (!silinen) return
      queryClient.setQueryData<Gorev[]>(anahtar, (liste) => {
        if (!liste || liste.some((g) => g.id === id)) return liste
        const kopya = [...liste]
        kopya.splice(Math.min(baglam.indeks, kopya.length), 0, silinen)
        return kopya
      })
    },
    onSettled: yenile,
  }

  return { olustur, guncelle, yapildiIsaretle, sil }
}

export interface IsaretYazmaIslemleri {
  manuelIsaretKaydet: (girdi: ManuelIsaretGirdisi) => Promise<void>
  manuelIsaretSil: (girdi: { hedefId: string; tarih: GunAnahtari }) => Promise<void>
}

interface IsaretBaglam {
  onceki: ManuelIsaret[] | undefined
}

/** Manuel işaret mutasyon seçenekleri; ileri/geri yazmalar `isaretler` kapsamında sırayla gider. */
export function isaretMutasyonSecenekleri(
  queryClient: QueryClient,
  islemler: IsaretYazmaIslemleri,
) {
  const anahtar = SORGU_ANAHTARLARI.isaretler
  const yenile = () =>
    kapsamdaBekleyen(queryClient, ISARET_KAPSAMI.id) <= 1
      ? queryClient.invalidateQueries({ queryKey: anahtar })
      : undefined

  async function onceki(): Promise<IsaretBaglam> {
    await queryClient.cancelQueries({ queryKey: anahtar })
    return { onceki: queryClient.getQueryData<ManuelIsaret[]>(anahtar) }
  }

  function geriAl(baglam: IsaretBaglam | undefined) {
    if (baglam?.onceki) queryClient.setQueryData(anahtar, baglam.onceki)
  }

  const kaydet: UseMutationOptions<void, unknown, ManuelIsaretGirdisi, IsaretBaglam> = {
    scope: ISARET_KAPSAMI,
    mutationFn: islemler.manuelIsaretKaydet,
    onMutate: async (girdi) => {
      const baglam = await onceki()
      queryClient.setQueryData<ManuelIsaret[]>(anahtar, (liste = []) => [
        ...liste.filter((i) => !(i.hedefId === girdi.hedefId && i.tarih === girdi.tarih)),
        { hedefId: girdi.hedefId, tarih: girdi.tarih, deger: girdi.deger, not: girdi.not ?? '' },
      ])
      return baglam
    },
    onError: (_hata, _girdi, baglam) => geriAl(baglam),
    onSettled: yenile,
  }

  const sil: UseMutationOptions<
    void,
    unknown,
    { hedefId: string; tarih: GunAnahtari },
    IsaretBaglam
  > = {
    scope: ISARET_KAPSAMI,
    mutationFn: islemler.manuelIsaretSil,
    onMutate: async (girdi) => {
      const baglam = await onceki()
      queryClient.setQueryData<ManuelIsaret[]>(anahtar, (liste = []) =>
        liste.filter((i) => !(i.hedefId === girdi.hedefId && i.tarih === girdi.tarih)),
      )
      return baglam
    },
    onError: (_hata, _girdi, baglam) => geriAl(baglam),
    onSettled: yenile,
  }

  return { kaydet, sil }
}
