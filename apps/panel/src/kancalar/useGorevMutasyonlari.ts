import type { Gorev, GorevGirdisi } from '@checkpaper/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { gorevGuncelle, gorevOlustur, gorevSil, gorevYapildiIsaretle } from '../db/mutasyonlar.ts'
import { SORGU_ANAHTARLARI } from '../db/sorgular.ts'

interface IyimserBaglam {
  onceki: Gorev[] | undefined
}

/**
 * Görev oluşturma, güncelleme, yapıldı işaretleme ve silme mutasyonları.
 * `guncelle`, `yapildiIsaretle` ve `sil` iyimser güncellenir; hata olursa geri alınır.
 * Tümü sonunda listeyi yeniden çeker (tekrarlayan görev bitince yeni kopya görünür).
 */
export function useGorevMutasyonlari() {
  const queryClient = useQueryClient()
  const anahtar = SORGU_ANAHTARLARI.gorevler

  const yenile = () => queryClient.invalidateQueries({ queryKey: anahtar })

  async function onceki(): Promise<IyimserBaglam> {
    await queryClient.cancelQueries({ queryKey: anahtar })
    return { onceki: queryClient.getQueryData<Gorev[]>(anahtar) }
  }

  function geriAl(baglam: IyimserBaglam | undefined) {
    if (baglam?.onceki) queryClient.setQueryData(anahtar, baglam.onceki)
  }

  const olustur = useMutation<void, unknown, GorevGirdisi>({
    mutationFn: gorevOlustur,
    onSettled: yenile,
  })

  const guncelle = useMutation<void, unknown, { id: string; girdi: GorevGirdisi }, IyimserBaglam>({
    mutationFn: ({ id, girdi }) => gorevGuncelle(id, girdi),
    onMutate: async ({ id, girdi }) => {
      const baglam = await onceki()
      queryClient.setQueryData<Gorev[]>(anahtar, (liste = []) =>
        liste.map((g) => (g.id === id ? { ...g, ...girdi } : g)),
      )
      return baglam
    },
    onError: (_hata, _girdi, baglam) => geriAl(baglam),
    onSettled: yenile,
  })

  const yapildiIsaretle = useMutation<
    void,
    unknown,
    { id: string; yapildi: boolean },
    IyimserBaglam
  >({
    mutationFn: ({ id, yapildi }) => gorevYapildiIsaretle(id, yapildi),
    onMutate: async ({ id, yapildi }) => {
      const baglam = await onceki()
      queryClient.setQueryData<Gorev[]>(anahtar, (liste = []) =>
        liste.map((g) =>
          g.id === id
            ? { ...g, yapildiMs: yapildi ? Date.now() : null, tekrar: yapildi ? null : g.tekrar }
            : g,
        ),
      )
      return baglam
    },
    onError: (_hata, _girdi, baglam) => geriAl(baglam),
    onSettled: yenile,
  })

  const sil = useMutation<void, unknown, string, IyimserBaglam>({
    mutationFn: gorevSil,
    onMutate: async (id) => {
      const baglam = await onceki()
      queryClient.setQueryData<Gorev[]>(anahtar, (liste = []) => liste.filter((g) => g.id !== id))
      return baglam
    },
    onError: (_hata, _girdi, baglam) => geriAl(baglam),
    onSettled: yenile,
  })

  return { olustur, guncelle, yapildiIsaretle, sil }
}
