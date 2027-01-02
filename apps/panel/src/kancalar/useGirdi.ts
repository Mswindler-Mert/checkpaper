import {
  gunEkle,
  ilkGecerliBaslangic,
  VARSAYILAN_AYARLAR,
  type Girdi,
  type Oturum,
} from '@checkpaper/core'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'

import {
  ayarlariGetir,
  hedefleriVeSurumleriGetir,
  SORGU_ANAHTARLARI,
  tumIsaretleriGetir,
  tumMetrikleriGetir,
  tumOturumlariGetir,
} from '../db/sorgular.ts'
import { useBugun } from './useBugun.ts'

/** Geçmiş ekranı (60 gün) ve aktif hedeflerin en erken başlangıcı için minimum okuma penceresi. */
const VARSAYILAN_GERIYE_BAKIS_GUN = 60

export interface GirdiDurumu {
  girdi: Girdi
  ayarlarSatiriVarMi: boolean
  yukleniyor: boolean
  hata: unknown
  yenile: () => void
}

export function useGirdi(): GirdiDurumu {
  const queryClient = useQueryClient()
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

  const ayarlar = ayarlarSorgu.data ?? VARSAYILAN_AYARLAR
  const { bugun: bugunGunu } = useBugun(ayarlar)
  const pencereBaslangicIso = useMemo(() => {
    const varsayilanAltSinir = gunEkle(bugunGunu, -VARSAYILAN_GERIYE_BAKIS_GUN)
    const enErkenSurum = ilkGecerliBaslangic(hedeflerSorgu.data?.surumler ?? [])
    const referansGun =
      enErkenSurum !== undefined && enErkenSurum < varsayilanAltSinir
        ? enErkenSurum
        : varsayilanAltSinir
    // Sınır taşan gece oturumlarını kaçırmamak için 1 tam gün öncesinin 00:00 UTC anı (K6).
    return `${gunEkle(referansGun, -1)}T00:00:00.000Z`
  }, [bugunGunu, hedeflerSorgu.data?.surumler])

  const oturumlarSorgu = useQuery({
    queryKey: SORGU_ANAHTARLARI.oturumlar(pencereBaslangicIso),
    queryFn: () => tumOturumlariGetir(pencereBaslangicIso),
    enabled: hedeflerSorgu.isSuccess,
    // Gün değişince pencere de değişir; yenisi gelene kadar (internet yoksa hep) eldeki oturumlar durur.
    placeholderData: () =>
      queryClient
        .getQueriesData<Oturum[]>({ queryKey: ['oturumlar'] })
        .findLast(([, veri]) => veri !== undefined)?.[1],
  })

  const girdi = useMemo<Girdi>(
    () => ({
      ayarlar,
      hedefler: hedeflerSorgu.data?.hedefler ?? [],
      surumler: hedeflerSorgu.data?.surumler ?? [],
      isaretler: isaretlerSorgu.data ?? [],
      metrikler: metriklerSorgu.data ?? [],
      oturumlar: oturumlarSorgu.data ?? [],
    }),
    [ayarlar, hedeflerSorgu.data, isaretlerSorgu.data, metriklerSorgu.data, oturumlarSorgu.data],
  )

  const yukleniyor =
    ayarlarSorgu.isPending ||
    hedeflerSorgu.isPending ||
    isaretlerSorgu.isPending ||
    metriklerSorgu.isPending ||
    (hedeflerSorgu.isSuccess && oturumlarSorgu.isPending)

  const hata =
    ayarlarSorgu.error ??
    hedeflerSorgu.error ??
    isaretlerSorgu.error ??
    metriklerSorgu.error ??
    oturumlarSorgu.error

  function yenile() {
    void ayarlarSorgu.refetch()
    void hedeflerSorgu.refetch()
    void isaretlerSorgu.refetch()
    void metriklerSorgu.refetch()
    if (hedeflerSorgu.isSuccess) {
      void oturumlarSorgu.refetch()
    }
  }

  return {
    girdi,
    ayarlarSatiriVarMi: ayarlarSorgu.data !== undefined,
    yukleniyor,
    hata,
    yenile,
  }
}
