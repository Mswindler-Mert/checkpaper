import type { Ayarlar, Gorev, GunAnahtari } from '@checkpaper/core'

import { gorevGirdisi, gorevTasi } from '../bilesenler/hizliGorev.ts'
import { geriAlDeposu } from './geriAlDeposu.ts'
import { useGorevMutasyonlari } from './useGorevMutasyonlari.ts'
import { useIsaretMutasyonlari } from './useIsaretMutasyonlari.ts'

/** Bitirme, silme, taşıma ve hedef işareti; her birinin ardından 5 saniye "Geri al" çıkar. */
export function useGeriAlinir() {
  const { yapildiIsaretle, sil, guncelle } = useGorevMutasyonlari()
  const isaret = useIsaretMutasyonlari()

  function gorevBitir(gorev: Gorev, yapildi: boolean) {
    if (!yapildi) {
      yapildiIsaretle.mutate({ id: gorev.id, yapildi })
      return
    }
    const metin = `${gorev.baslik} bitti`
    if (gorev.tekrar !== null) {
      // Tekrarlı görev bitince sunucu yeni kopyayı hemen açar; geri almak temiz olsun diye yazma bekletilir.
      geriAlDeposu.goster({
        metin,
        geriAl: () => {},
        kesinlestir: () => yapildiIsaretle.mutateAsync({ id: gorev.id, yapildi: true }),
        ortu: { id: gorev.id, durum: { bittiMs: Date.now() } },
      })
      return
    }
    yapildiIsaretle.mutate({ id: gorev.id, yapildi: true })
    geriAlDeposu.goster({
      metin,
      geriAl: () => yapildiIsaretle.mutate({ id: gorev.id, yapildi: false }),
    })
  }

  function gorevSil(gorev: Gorev) {
    geriAlDeposu.goster({
      metin: `${gorev.baslik} silindi`,
      geriAl: () => {},
      kesinlestir: () => sil.mutateAsync(gorev.id),
      ortu: { id: gorev.id, durum: 'silindi' },
    })
  }

  function gorevleriTasi(
    gorevler: readonly Gorev[],
    gun: GunAnahtari,
    gunAdi: string,
    ayarlar: Ayarlar,
  ) {
    const simdiMs = Date.now()
    for (const g of gorevler) {
      guncelle.mutate({ id: g.id, girdi: gorevTasi(g, gun, simdiMs, ayarlar) })
    }
    geriAlDeposu.goster({
      metin: `${gorevler.length === 1 ? gorevler[0]?.baslik : `${gorevler.length} iş`} ${gunAdi} alındı`,
      geriAl: () => {
        for (const g of gorevler) guncelle.mutate({ id: g.id, girdi: gorevGirdisi(g) })
      },
    })
  }

  /** `onceki`: bugün zaten elle yazılmış değer; yoksa geri alınca işaret silinir. */
  function hedefIsaretle(
    hedef: { hedefId: string; baslik: string },
    tarih: GunAnahtari,
    deger: number,
    onceki: number | undefined,
  ) {
    const { hedefId } = hedef
    isaret.kaydet.mutate({ hedefId, tarih, deger })
    geriAlDeposu.goster({
      metin: `${hedef.baslik} işaretlendi`,
      geriAl: () =>
        onceki === undefined
          ? isaret.sil.mutate({ hedefId, tarih })
          : isaret.kaydet.mutate({ hedefId, tarih, deger: onceki }),
    })
  }

  return {
    gorevBitir,
    gorevSil,
    gorevleriTasi,
    hedefIsaretle,
    hata: yapildiIsaretle.error ?? sil.error ?? guncelle.error ?? isaret.hata,
  }
}
