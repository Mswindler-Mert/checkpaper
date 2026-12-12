import type { GunAnahtari, ManuelIsaret } from '@checkpaper/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { manuelIsaretKaydet, manuelIsaretSil, type ManuelIsaretGirdisi } from '../db/mutasyonlar.ts'
import { SORGU_ANAHTARLARI } from '../db/sorgular.ts'

interface IyimserBaglam {
  onceki: ManuelIsaret[] | undefined
}

/**
 * Manuel tik/değer yazma ve silme mutasyonları. Önbellek iyimser güncellenir (`onMutate`),
 * hata olursa geri alınır (`onError`), her durumda sunucudan yenilenir (`onSettled`).
 */
export function useIsaretMutasyonlari() {
  const queryClient = useQueryClient()
  const anahtar = SORGU_ANAHTARLARI.isaretler

  const yenile = () => queryClient.invalidateQueries({ queryKey: anahtar })

  async function onceki(): Promise<IyimserBaglam> {
    await queryClient.cancelQueries({ queryKey: anahtar })
    return { onceki: queryClient.getQueryData<ManuelIsaret[]>(anahtar) }
  }

  function geriAl(baglam: IyimserBaglam | undefined) {
    if (baglam?.onceki) queryClient.setQueryData(anahtar, baglam.onceki)
  }

  const kaydet = useMutation<void, unknown, ManuelIsaretGirdisi, IyimserBaglam>({
    mutationFn: manuelIsaretKaydet,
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
  })

  const sil = useMutation<void, unknown, { hedefId: string; tarih: GunAnahtari }, IyimserBaglam>({
    mutationFn: manuelIsaretSil,
    onMutate: async (girdi) => {
      const baglam = await onceki()
      queryClient.setQueryData<ManuelIsaret[]>(anahtar, (liste = []) =>
        liste.filter((i) => !(i.hedefId === girdi.hedefId && i.tarih === girdi.tarih)),
      )
      return baglam
    },
    onError: (_hata, _girdi, baglam) => geriAl(baglam),
    onSettled: yenile,
  })

  return { kaydet, sil, hata: kaydet.error ?? sil.error }
}
