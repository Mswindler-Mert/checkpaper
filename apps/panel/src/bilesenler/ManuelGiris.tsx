import { metrikBilgisi, type GunAnahtari, type Periyot } from '@checkpaper/core'
import { useState } from 'react'

import { ondalikSayiCoz } from '../db/donustur.ts'
import { useIsaretMutasyonlari } from '../kancalar/useIsaretMutasyonlari.ts'

/**
 * Bir hedefin tek bir gün için manuel girişi:
 * - tik metrikleri (`manuel`): yapıldı / geri al
 * - haftalık hedefler: o günün katkısı için +1 / −1 sayaç
 * - diğerleri: sayısal değer girişi (manuel değer otomatik değeri geçersiz kılar)
 */
export function ManuelGiris({
  hedefId,
  metrik,
  periyot,
  gun,
  deger,
  manuelMi,
  birim,
}: {
  hedefId: string
  metrik: string
  periyot: Periyot
  gun: GunAnahtari
  deger: number | undefined
  manuelMi: boolean
  birim: string
}) {
  const { kaydet, sil } = useIsaretMutasyonlari()
  const baslangicMetni =
    deger === undefined
      ? ''
      : !manuelMi && birim === 'dk' && !Number.isInteger(deger)
        ? String(Math.round(deger * 10) / 10)
        : String(deger)
  const [metin, setMetin] = useState(baslangicMetni)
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
          yapildi
            ? 'border border-zinc-700 text-zinc-300 hover:bg-zinc-800'
            : 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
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
          className="size-8 rounded-lg border border-zinc-700 text-sm text-zinc-200 hover:bg-zinc-800 disabled:opacity-30"
        >
          −
        </button>
        <span className="min-w-8 text-center font-mono text-sm text-zinc-100">{mevcut}</span>
        <button
          type="button"
          onClick={() => yaz(mevcut + 1)}
          aria-label="Bir artır"
          className="size-8 rounded-lg bg-emerald-500 text-sm font-medium text-zinc-950 hover:bg-emerald-400"
        >
          +
        </button>
        <span className="text-xs text-zinc-500">bugünkü katkı ({birim})</span>
      </div>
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
          aria-label={`Değer (${birim})`}
          placeholder={birim}
          value={metin}
          onChange={(o) => setMetin(o.target.value)}
          onKeyDown={(o) => {
            if (o.key === 'Enter') degerKaydet()
          }}
          className="w-28 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-sm text-zinc-100 outline-none focus:border-emerald-500"
        />
        <button
          type="button"
          onClick={degerKaydet}
          className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-zinc-950 hover:bg-emerald-400"
        >
          Kaydet
        </button>
        {manuelMi && (
          <button
            type="button"
            onClick={() => sil.mutate({ hedefId, tarih: gun })}
            className="rounded-lg border border-zinc-700 px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            Manueli kaldır
          </button>
        )}
      </div>
      {hata && <p className="text-xs text-red-300">{hata}</p>}
    </div>
  )
}
