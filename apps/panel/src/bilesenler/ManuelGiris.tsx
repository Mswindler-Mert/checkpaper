import { metrikBilgisi, type GunAnahtari, type Periyot } from '@checkpaper/core'
import { useState } from 'react'

import { ondalikSayiCoz } from '../db/donustur.ts'
import { useIsaretMutasyonlari } from '../kancalar/useIsaretMutasyonlari.ts'

/**
 * Bir hedefin tek bir gün için manuel girişi:
 * - tik metrikleri (`manuel`): yapıldı / geri al
 * - haftalık hedefler: o günün katkısı için +1 / −1 sayaç
 * - diğerleri: kendiliğinden ölçülür; sayı kutusu "Düzelt"e basınca açılır (elle değer ölçülenin yerine geçer)
 */
export function ManuelGiris({
  hedefId,
  metrik,
  periyot,
  gun,
  deger,
  manuelMi,
  birim,
  acikBasla = false,
}: {
  hedefId: string
  metrik: string
  periyot: Periyot
  gun: GunAnahtari
  deger: number | undefined
  manuelMi: boolean
  birim: string
  /** Çağıran zaten bir dokunuşla açtıysa sayı kutusu beklemeden görünür. */
  acikBasla?: boolean
}) {
  const { kaydet, sil } = useIsaretMutasyonlari()
  const baslangicMetni =
    deger === undefined
      ? ''
      : !manuelMi && birim === 'dk' && !Number.isInteger(deger)
        ? String(Math.round(deger * 10) / 10)
        : String(deger)
  const [metin, setMetin] = useState(baslangicMetni)
  const [acik, setAcik] = useState(acikBasla)
  const [hata, setHata] = useState<string | null>(null)

  const tikMi = metrikBilgisi(metrik)?.birim === 'evet'
  const mevcut = deger ?? 0

  function yaz(yeni: number) {
    if (yeni <= 0 && periyot === 'haftalik') {
      sil.mutate({ hedefId, tarih: gun })
    } else {
      kaydet.mutate({ hedefId, tarih: gun, deger: yeni })
    }
  }

  if (tikMi) {
    const yapildi = manuelMi && mevcut >= 1
    return (
      <button
        type="button"
        onClick={() =>
          yapildi
            ? sil.mutate({ hedefId, tarih: gun })
            : kaydet.mutate({ hedefId, tarih: gun, deger: 1 })
        }
        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
          yapildi ? 'border border-gece-700 text-gece-300 hover:bg-gece-800' : 'dugme-isik '
        }`}
      >
        {yapildi ? 'Geri al' : 'Yapıldı'}
      </button>
    )
  }

  if (periyot === 'haftalik') {
    return (
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={mevcut <= 0}
          onClick={() => yaz(mevcut - 1)}
          aria-label="Bir azalt"
          className="size-8 rounded-lg border border-gece-700 text-sm text-gece-200 hover:bg-gece-800 disabled:opacity-30"
        >
          −
        </button>
        <span className="min-w-8 text-center font-mono text-sm text-gece-100">{mevcut}</span>
        <button
          type="button"
          onClick={() => yaz(mevcut + 1)}
          aria-label="Bir artır"
          className="dugme-isik size-8 rounded-lg text-sm"
        >
          +
        </button>
        <span className="text-xs text-gece-500">{birim}</span>
      </div>
    )
  }

  if (!acik) {
    return (
      <button
        type="button"
        onClick={() => setAcik(true)}
        className="min-h-11 rounded-lg px-3 font-semibold text-isik-300 hover:bg-gece-800"
      >
        Düzelt
      </button>
    )
  }

  function degerKaydet() {
    const sayi = ondalikSayiCoz(metin)
    if (sayi === null || sayi < 0) {
      setHata('Geçerli, negatif olmayan bir sayı girin.')
      return
    }
    setHata(null)
    kaydet.mutate({ hedefId, tarih: gun, deger: sayi })
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          inputMode="decimal"
          autoFocus={!acikBasla}
          aria-label={`Değer (${birim})`}
          placeholder={birim}
          value={metin}
          onChange={(o) => setMetin(o.target.value)}
          onKeyDown={(o) => {
            if (o.key === 'Enter') degerKaydet()
          }}
          className="w-28 rounded-lg border border-gece-700 bg-gece-950 px-2.5 py-1.5 font-mono text-sm text-gece-100 outline-none focus:border-isik-500"
        />
        <button
          type="button"
          onClick={degerKaydet}
          className="dugme-isik rounded-lg px-3 py-1.5 text-xs"
        >
          Kaydet
        </button>
        {manuelMi && (
          <button
            type="button"
            onClick={() => sil.mutate({ hedefId, tarih: gun })}
            className="rounded-lg border border-gece-700 px-2.5 py-1.5 text-xs text-gece-300 hover:bg-gece-800"
          >
            Ölçülene dön
          </button>
        )}
      </div>
      {hata && <p className="text-xs text-mercan-300">{hata}</p>}
    </div>
  )
}
