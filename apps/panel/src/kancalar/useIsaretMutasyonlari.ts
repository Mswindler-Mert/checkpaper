import { useMutation, useQueryClient } from '@tanstack/react-query'

import { manuelIsaretKaydet, manuelIsaretSil } from '../db/mutasyonlar.ts'
import { isaretMutasyonSecenekleri } from './gorevMutasyonlari.ts'

/**
 * Manuel tik/değer yazma ve silme mutasyonları. Önbellek iyimser güncellenir (`onMutate`),
 * hata olursa geri alınır (`onError`), aynı `scope` ile sırayla gider ve sonunda sunucudan yenilenir.
 */
export function useIsaretMutasyonlari() {
  const queryClient = useQueryClient()
  const secenekler = isaretMutasyonSecenekleri(queryClient, {
    manuelIsaretKaydet,
    manuelIsaretSil,
  })

  const kaydet = useMutation(secenekler.kaydet)
  const sil = useMutation(secenekler.sil)

  return { kaydet, sil, hata: kaydet.error ?? sil.error }
}
