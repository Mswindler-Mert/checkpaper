import type { Gorev } from '@checkpaper/core'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useSyncExternalStore } from 'react'

import { gorevleriGetir, SORGU_ANAHTARLARI } from '../db/sorgular.ts'
import { geriAlDeposu } from './geriAlDeposu.ts'

const BOS: readonly Gorev[] = []

export function useGeriAlDurumu() {
  return useSyncExternalStore(geriAlDeposu.dinle, geriAlDeposu.oku)
}

/** Görev listesi; "geri al" süresindeki silme ve bitirmeler uygulanmış görünür. */
export function useGorevler() {
  const sorgu = useQuery({ queryKey: SORGU_ANAHTARLARI.gorevler, queryFn: gorevleriGetir })
  const { ortu } = useGeriAlDurumu()
  const ham = sorgu.data ?? BOS
  const gorevler = useMemo(() => {
    if (ortu.size === 0) return ham
    return ham.flatMap((g) => {
      const durum = ortu.get(g.id)
      if (durum === 'silindi') return []
      return durum && g.yapildiMs === null ? [{ ...g, yapildiMs: durum.bittiMs }] : [g]
    })
  }, [ham, ortu])
  return { sorgu, gorevler }
}
