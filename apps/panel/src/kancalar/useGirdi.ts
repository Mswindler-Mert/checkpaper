import { VARSAYILAN_AYARLAR, type Girdi } from '@checkpaper/core'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import {
  ayarlariGetir,
  hedefleriVeSurumleriGetir,
  SORGU_ANAHTARLARI,
  tumIsaretleriGetir,
  tumMetrikleriGetir,
} from '../db/sorgular.ts'

export interface GirdiDurumu {
  girdi: Girdi
  ayarlarSatiriVarMi: boolean
  yukleniyor: boolean
  hata: unknown
  yenile: () => void
}

export function useGirdi(): GirdiDurumu {
  const ayarlarSorgu = useQuery({
    queryKey: SORGU_ANAHTARLARI.ayarlar,
    queryFn: ayarlariGetir,
  })

  const hedeflerSorgu = useQuery({
    queryKey: SORGU_ANAHTARLARI.hedefler,
    queryFn: hedefleriVeSurumleriGetir,
  })

  const isaretlerSorgu = useQuery({
    queryKey: SORGU_ANAHTARLARI.isaretler,
    queryFn: tumIsaretleriGetir,
  })

  const metriklerSorgu = useQuery({
    queryKey: SORGU_ANAHTARLARI.metrikler,
    queryFn: tumMetrikleriGetir,
  })

  const girdi = useMemo<Girdi>(
    () => ({
      ayarlar: ayarlarSorgu.data ?? VARSAYILAN_AYARLAR,
      hedefler: hedeflerSorgu.data?.hedefler ?? [],
      surumler: hedeflerSorgu.data?.surumler ?? [],
      isaretler: isaretlerSorgu.data ?? [],
      metrikler: metriklerSorgu.data ?? [],
    }),
    [ayarlarSorgu.data, hedeflerSorgu.data, isaretlerSorgu.data, metriklerSorgu.data],
  )

  const yukleniyor =
    ayarlarSorgu.isPending ||
    hedeflerSorgu.isPending ||
    isaretlerSorgu.isPending ||
    metriklerSorgu.isPending

  const hata =
    ayarlarSorgu.error ?? hedeflerSorgu.error ?? isaretlerSorgu.error ?? metriklerSorgu.error

  function yenile() {
    void ayarlarSorgu.refetch()
    void hedeflerSorgu.refetch()
    void isaretlerSorgu.refetch()
    void metriklerSorgu.refetch()
  }

  return {
    girdi,
    ayarlarSatiriVarMi: ayarlarSorgu.data !== undefined,
    yukleniyor,
    hata,
    yenile,
  }
}
