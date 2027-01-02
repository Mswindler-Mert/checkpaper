import { useMutation, useQueryClient } from '@tanstack/react-query'

import { gorevGuncelle, gorevOlustur, gorevSil, gorevYapildiIsaretle } from '../db/mutasyonlar.ts'
import { gorevMutasyonSecenekleri } from './gorevMutasyonlari.ts'

/**
 * Görev oluşturma, güncelleme, yapıldı işaretleme ve silme mutasyonları.
 * Tümü iyimser güncellenir, hata olursa geri alınır ve aynı `scope` ile sırayla sunucuya gider.
 */
export function useGorevMutasyonlari() {
  const queryClient = useQueryClient()
  const secenekler = gorevMutasyonSecenekleri(queryClient, {
    gorevOlustur,
    gorevGuncelle,
    gorevYapildiIsaretle,
    gorevSil,
  })

  const olustur = useMutation(secenekler.olustur)
  const guncelle = useMutation(secenekler.guncelle)
  const yapildiIsaretle = useMutation(secenekler.yapildiIsaretle)
  const sil = useMutation(secenekler.sil)

  return { olustur, guncelle, yapildiIsaretle, sil }
}
