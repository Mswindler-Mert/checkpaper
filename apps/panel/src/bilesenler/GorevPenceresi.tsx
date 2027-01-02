import type { Gorev, GorevGirdisi, GunAnahtari } from '@checkpaper/core'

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
  const ortak = { mevcutIsAdlari: isAdlari, bugun, saatDilimi, iptal: kapat }
  const { gorev } = taslak

  return (
    <Modal acik baslik={gorev ? 'Görevi düzenle' : 'Yeni görev'} kapat={kapat}>
      {gorev ? (
        <GorevFormu
          {...ortak}
          mevcutGorev={gorev}
          yukleniyor={guncelle.isPending}
          hata={guncelle.error}
          kaydet={(girdi) => guncelle.mutate({ id: gorev.id, girdi }, { onSuccess: kapat })}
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
          yukleniyor={olustur.isPending}
          hata={olustur.error}
          kaydet={(girdi) => {
            if (!olustur.isPending) olustur.mutate(girdi, { onSuccess: kapat })
          }}
        />
      )}
    </Modal>
  )
}
