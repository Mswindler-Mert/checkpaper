import type { Ayarlar, Gorev, GorevGirdisi, GunAnahtari } from '@checkpaper/core'
import { useState } from 'react'

import { gorevGirdisi, gorevTasi } from '../bilesenler/hizliGorev.ts'
import { geriAlDeposu } from './geriAlDeposu.ts'
import { geciciGorevMi } from './gorevMutasyonlari.ts'
import { useGorevMutasyonlari } from './useGorevMutasyonlari.ts'
import { useIsaretMutasyonlari } from './useIsaretMutasyonlari.ts'

export interface GeriAlinirBagimliliklari {
  depo: Pick<typeof geriAlDeposu, 'goster' | 'bekleyenBitirmeyiIptalEt'>
  yapildiIsaretle: {
    mutate: (girdi: { id: string; yapildi: boolean }) => void
    mutateAsync: (girdi: { id: string; yapildi: boolean }) => Promise<void>
  }
  sil: {
    mutateAsync: (id: string) => Promise<void>
  }
  guncelle: {
    mutateAsync: (girdi: { id: string; girdi: GorevGirdisi }) => Promise<void>
  }
  isaret: {
    kaydet: { mutate: (girdi: { hedefId: string; tarih: GunAnahtari; deger: number }) => void }
    sil: { mutate: (girdi: { hedefId: string; tarih: GunAnahtari }) => void }
  }
  tasimaHatasiAyarla: (hata: unknown) => void
  simdiMs?: () => number
}

export function geriAlinirIslemleriYap({
  depo,
  yapildiIsaretle,
  sil,
  guncelle,
  isaret,
  tasimaHatasiAyarla,
  simdiMs = Date.now,
}: GeriAlinirBagimliliklari) {
  function gorevBitir(gorev: Gorev, yapildi: boolean) {
    if (geciciGorevMi(gorev.id)) return
    tasimaHatasiAyarla(null)
    if (!yapildi) {
      if (depo.bekleyenBitirmeyiIptalEt(gorev.id)) return
      yapildiIsaretle.mutate({ id: gorev.id, yapildi })
      return
    }
    const metin = `${gorev.baslik} bitti`
    if (gorev.tekrar !== null) {
      // Tekrarlı görev bitince sunucu yeni kopyayı hemen açar; geri almak temiz olsun diye yazma bekletilir.
      depo.goster({
        metin,
        hataMetni: `${gorev.baslik} kaydedilemedi`,
        geriAl: () => {},
        kesinlestir: () => yapildiIsaretle.mutateAsync({ id: gorev.id, yapildi: true }),
        ortu: { id: gorev.id, durum: { bittiMs: simdiMs() } },
      })
      return
    }
    yapildiIsaretle.mutate({ id: gorev.id, yapildi: true })
    depo.goster({
      metin,
      geriAl: () => yapildiIsaretle.mutate({ id: gorev.id, yapildi: false }),
    })
  }

  function gorevSil(gorev: Gorev) {
    if (geciciGorevMi(gorev.id)) return
    tasimaHatasiAyarla(null)
    depo.goster({
      metin: `${gorev.baslik} silindi`,
      hataMetni: `${gorev.baslik} silinemedi`,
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
    const tasinacaklar = gorevler.filter((g) => !geciciGorevMi(g.id))
    if (tasinacaklar.length === 0) return
    const simdi = simdiMs()
    const calistir = (istekler: readonly { id: string; girdi: GorevGirdisi }[]) => {
      tasimaHatasiAyarla(null)
      let ilkHata = false
      for (const istek of istekler) {
        guncelle.mutateAsync(istek).catch((hata: unknown) => {
          if (!ilkHata) {
            ilkHata = true
            tasimaHatasiAyarla(hata)
          }
        })
      }
    }
    calistir(tasinacaklar.map((g) => ({ id: g.id, girdi: gorevTasi(g, gun, simdi, ayarlar) })))
    depo.goster({
      metin: `${tasinacaklar.length === 1 ? tasinacaklar[0]?.baslik : `${tasinacaklar.length} iş`} ${gunAdi} alındı`,
      geriAl: () => {
        calistir(tasinacaklar.map((g) => ({ id: g.id, girdi: gorevGirdisi(g) })))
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
    tasimaHatasiAyarla(null)
    const { hedefId } = hedef
    isaret.kaydet.mutate({ hedefId, tarih, deger })
    depo.goster({
      metin: `${hedef.baslik} işaretlendi`,
      geriAl: () =>
        onceki === undefined
          ? isaret.sil.mutate({ hedefId, tarih })
          : isaret.kaydet.mutate({ hedefId, tarih, deger: onceki }),
    })
  }

  return { gorevBitir, gorevSil, gorevleriTasi, hedefIsaretle }
}

/** Bitirme, silme, taşıma ve hedef işareti; her birinin ardından 5 saniye "Geri al" çıkar. */
export function useGeriAlinir() {
  const { yapildiIsaretle, sil, guncelle } = useGorevMutasyonlari()
  const isaret = useIsaretMutasyonlari()
  const [tasimaHatasi, setTasimaHatasi] = useState<unknown>(null)

  const islemler = geriAlinirIslemleriYap({
    depo: geriAlDeposu,
    yapildiIsaretle,
    sil,
    guncelle,
    isaret,
    tasimaHatasiAyarla: setTasimaHatasi,
  })

  return {
    ...islemler,
    hata: tasimaHatasi ?? yapildiIsaretle.error ?? sil.error ?? guncelle.error ?? isaret.hata,
  }
}
