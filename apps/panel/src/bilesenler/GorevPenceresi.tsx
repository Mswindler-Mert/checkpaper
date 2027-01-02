import type { Gorev, GorevGirdisi, GunAnahtari } from '@checkpaper/core'
import { onlineManager } from '@tanstack/react-query'
import { useRef } from 'react'

import { useCevrimici } from '../kancalar/useCevrimici.ts'
import { useGorevMutasyonlari } from '../kancalar/useGorevMutasyonlari.ts'
import { GorevFormu } from '../sayfalar/GorevFormu.tsx'
import { Modal } from './Modal.tsx'

/** Düzenlenen görev ya da yeni görevin başlangıç değerleri. */
export type GorevTaslagi =
  | { gorev: Gorev }
  | { gorev?: undefined; baslik: string; isAdi: string; plan: Pick<GorevGirdisi, 'gun' | 'hafta'> }

/** Ayrıntılı ekleme ve düzenleme penceresi; Bugün ve Plan ekranları ortak kullanır. */
export function GorevPenceresi({
  taslak,
  isAdlari,
  bugun,
  saatDilimi,
  kapat,
  sil,
}: {
  taslak: GorevTaslagi
  isAdlari: readonly string[]
  bugun: GunAnahtari
  saatDilimi: string
  kapat: () => void
  sil: (gorev: Gorev) => void
}) {
  const { olustur, guncelle } = useGorevMutasyonlari()
  const cevrimici = useCevrimici()
  const gonderiliyor = useRef(false)
  const ortak = { mevcutIsAdlari: isAdlari, bugun, saatDilimi, iptal: kapat }
  const { gorev } = taslak
  const kilitli = (m: { isPending: boolean; isPaused: boolean }) =>
    m.isPending && (!m.isPaused || cevrimici)

  return (
    <Modal acik baslik={gorev ? 'Görevi düzenle' : 'Yeni görev'} kapat={kapat}>
      {gorev ? (
        <GorevFormu
          {...ortak}
          mevcutGorev={gorev}
          yukleniyor={kilitli(guncelle)}
          hata={guncelle.error}
          kaydet={(girdi) => {
            if (gonderiliyor.current) return
            gonderiliyor.current = true
            if (!onlineManager.isOnline()) {
              guncelle.mutate({ id: gorev.id, girdi })
              kapat()
              return
            }
            guncelle.mutate(
              { id: gorev.id, girdi },
              {
                onSuccess: kapat,
                onSettled: () => {
                  gonderiliyor.current = false
                },
              },
            )
          }}
          silIstegi={() => {
            kapat()
            sil(gorev)
          }}
        />
      ) : (
        <GorevFormu
          {...ortak}
          baslangicBaslik={taslak.baslik}
          baslangicIsAdi={taslak.isAdi}
          baslangicPlani={taslak.plan}
          yukleniyor={kilitli(olustur)}
          hata={olustur.error}
          kaydet={(girdi) => {
            if (gonderiliyor.current) return
            gonderiliyor.current = true
            if (!onlineManager.isOnline()) {
              olustur.mutate(girdi)
              kapat()
              return
            }
            olustur.mutate(girdi, {
              onSuccess: kapat,
              onSettled: () => {
                gonderiliyor.current = false
              },
            })
          }}
        />
      )}
    </Modal>
  )
}
