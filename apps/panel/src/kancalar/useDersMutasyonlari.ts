import type { Ders, DersDegisikligi, KonuDurumu, KonuYazimi } from '@checkpaper/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import {
  dersKapasitesiniKaydet,
  dersKaydet,
  dersSil,
  konuDurumuKaydet,
  konulariKaydet,
  konuSil,
  raporuUygula,
  type DersGirdisi,
} from '../db/mutasyonlar.ts'
import { SORGU_ANAHTARLARI } from '../db/sorgular.ts'

/** Ders, konu, rapor ve kapasite mutasyonları. Konu durumu iyimser güncellenir; hata olursa geri alınır. */
export function useDersMutasyonlari() {
  const queryClient = useQueryClient()
  const anahtar = SORGU_ANAHTARLARI.dersler
  const yenile = () => queryClient.invalidateQueries({ queryKey: anahtar })

  const kaydet = useMutation<string, unknown, { id: string | null; ders: DersGirdisi }>({
    mutationFn: ({ id, ders }) => dersKaydet(id, ders),
    onSettled: yenile,
  })
  const sil = useMutation<void, unknown, string>({ mutationFn: dersSil, onSettled: yenile })
  const konuKaydet = useMutation<void, unknown, { dersId: string; konu: KonuYazimi }>({
    mutationFn: ({ dersId, konu }) => konulariKaydet(dersId, [konu]),
    onSettled: yenile,
  })
  const konuyuSil = useMutation<void, unknown, string>({ mutationFn: konuSil, onSettled: yenile })
  const rapor = useMutation<void, unknown, readonly DersDegisikligi[]>({
    mutationFn: raporuUygula,
    onSettled: yenile,
  })

  const konuDurumu = useMutation<
    void,
    unknown,
    { id: string; durum: KonuDurumu },
    { onceki: Ders[] | undefined }
  >({
    mutationFn: ({ id, durum }) => konuDurumuKaydet(id, durum),
    onMutate: async ({ id, durum }) => {
      await queryClient.cancelQueries({ queryKey: anahtar })
      const onceki = queryClient.getQueryData<Ders[]>(anahtar)
      queryClient.setQueryData<Ders[]>(anahtar, (liste = []) =>
        liste.map((d) => ({
          ...d,
          konular: d.konular.map((k) => (k.id === id ? { ...k, durum } : k)),
        })),
      )
      return { onceki }
    },
    onError: (_hata, _girdi, baglam) => {
      if (baglam?.onceki) queryClient.setQueryData(anahtar, baglam.onceki)
    },
    onSettled: yenile,
  })

  const kapasite = useMutation<void, unknown, number>({
    mutationFn: dersKapasitesiniKaydet,
    onSettled: () => queryClient.invalidateQueries({ queryKey: SORGU_ANAHTARLARI.dersKapasitesi }),
  })

  return { kaydet, sil, konuKaydet, konuyuSil, rapor, konuDurumu, kapasite }
}
