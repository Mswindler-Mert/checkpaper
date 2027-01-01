import {
  dersKoduUret,
  gecerliGunMu,
  gunAnahtariYap,
  sonTarihCoz,
  sonTarihYap,
  yeniKonuKodu,
  type Ders,
  type DersKonusu,
  type DersTuru,
  type KonuYazimi,
} from '@checkpaper/core'
import { useState, type FormEvent, type ReactNode } from 'react'

import { HataKutusu } from '../bilesenler/HataKutusu.tsx'
import type { DersGirdisi } from '../db/mutasyonlar.ts'

const GIRDI =
  'scheme-dark min-h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-emerald-500 disabled:opacity-50'

function FormAlti({
  yukleniyor,
  hata,
  iptal,
  silIstegi,
}: {
  yukleniyor: boolean
  hata: unknown
  iptal: () => void
  silIstegi: (() => void) | undefined
}) {
  return (
    <>
      <HataKutusu hata={hata} />
      <div className="mt-1 flex items-center justify-end gap-2">
        {silIstegi && (
          <button
            type="button"
            onClick={silIstegi}
            disabled={yukleniyor}
            className="mr-auto min-h-10 rounded-lg border border-red-500/30 px-4 py-2 text-sm text-red-300 hover:bg-red-500/10"
          >
            Sil
          </button>
        )}
        <button
          type="button"
          onClick={iptal}
          className="min-h-10 rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
        >
          İptal
        </button>
        <button
          type="submit"
          disabled={yukleniyor}
          className="min-h-10 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          {yukleniyor ? 'Kaydediliyor…' : 'Kaydet'}
        </button>
      </div>
    </>
  )
}

function Alan({ etiket, children }: { etiket: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium text-zinc-200">{etiket}</span>
      {children}
    </label>
  )
}

/** Dolu kodlarla çakışmayan ders kodu: `numeric`, `numeric-2`… */
function bosDersKodu(ad: string, dersler: readonly Ders[]): string {
  const temel = dersKoduUret(ad)
  const dolu = new Set(dersler.map((d) => d.kod))
  let kod = temel
  for (let i = 2; dolu.has(kod); i += 1) kod = `${temel.slice(0, 20)}-${i}`
  return kod
}

export function DersFormu({
  mevcut,
  dersler,
  saatDilimi,
  yukleniyor,
  hata,
  kaydet,
  iptal,
  silIstegi,
}: {
  mevcut: Ders | null
  dersler: readonly Ders[]
  saatDilimi: string
  yukleniyor: boolean
  hata: unknown
  kaydet: (ders: DersGirdisi) => void
  iptal: () => void
  silIstegi?: () => void
}) {
  const ilkTarih =
    mevcut?.tarihMs === null || mevcut === null ? null : sonTarihCoz(mevcut.tarihMs, saatDilimi)
  const [ad, setAd] = useState(mevcut?.ad ?? '')
  const [tur, setTur] = useState<DersTuru>(mevcut?.tur ?? 'sinav')
  const [gun, setGun] = useState<string>(ilkTarih?.tarih ?? '')
  const [saat, setSaat] = useState(ilkTarih?.saat ?? '09:00')
  const [kapsamBelli, setKapsamBelli] = useState(mevcut?.kapsamBelli ?? true)
  const [gecersiz, setGecersiz] = useState<string | null>(null)

  function gonder(olay: FormEvent<HTMLFormElement>) {
    olay.preventDefault()
    if (ad.trim() === '') return setGecersiz('Ders adı boş olamaz.')
    if (gun !== '' && !gecerliGunMu(gun)) return setGecersiz('Geçerli bir tarih seçin.')
    setGecersiz(null)
    kaydet({
      kod: mevcut?.kod ?? bosDersKodu(ad, dersler),
      ad: ad.trim(),
      tur,
      tarihMs: gun === '' ? null : sonTarihYap(gunAnahtariYap(gun), saat || '09:00', saatDilimi),
      kapsamBelli,
    })
  }

  return (
    <form onSubmit={gonder} className="flex flex-col gap-4">
      <Alan etiket="Ders adı">
        <input
          required
          maxLength={60}
          value={ad}
          onChange={(o) => setAd(o.target.value)}
          className={GIRDI}
        />
      </Alan>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Alan etiket="Tür">
          <select
            value={tur}
            onChange={(o) => setTur(o.target.value as DersTuru)}
            className={GIRDI}
          >
            <option value="sinav">Sınav</option>
            <option value="teslim">Teslim</option>
          </select>
        </Alan>
        <Alan etiket="Tarih">
          <input
            type="date"
            value={gun}
            onChange={(o) => setGun(o.target.value)}
            className={GIRDI}
          />
        </Alan>
        <Alan etiket="Saat">
          <input
            type="time"
            disabled={gun === ''}
            value={saat}
            onChange={(o) => setSaat(o.target.value)}
            className={GIRDI}
          />
        </Alan>
      </div>
      <label className="flex items-center gap-2.5 text-sm text-zinc-200">
        <input
          type="checkbox"
          checked={kapsamBelli}
          onChange={(o) => setKapsamBelli(o.target.checked)}
          className="size-4 accent-emerald-500"
        />
        Sınav kapsamı belli
      </label>
      <FormAlti
        yukleniyor={yukleniyor}
        hata={gecersiz ?? hata}
        iptal={iptal}
        silIstegi={silIstegi}
      />
    </form>
  )
}

export function KonuFormu({
  ders,
  mevcut,
  yukleniyor,
  hata,
  kaydet,
  iptal,
  silIstegi,
}: {
  ders: Ders
  mevcut: DersKonusu | null
  yukleniyor: boolean
  hata: unknown
  kaydet: (konu: KonuYazimi) => void
  iptal: () => void
  silIstegi?: () => void
}) {
  const [ad, setAd] = useState(mevcut?.ad ?? '')
  const [sure, setSure] = useState(mevcut?.tahminiDk?.toString() ?? '')
  const [zayif, setZayif] = useState(mevcut?.zayif ?? false)
  const [gecersiz, setGecersiz] = useState<string | null>(null)

  function gonder(olay: FormEvent<HTMLFormElement>) {
    olay.preventDefault()
    if (ad.trim() === '') return setGecersiz('Konu adı boş olamaz.')
    setGecersiz(null)
    kaydet({
      kod: mevcut?.kod ?? yeniKonuKodu(new Set(ders.konular.map((k) => k.kod))),
      ad: ad.trim(),
      sira: mevcut?.sira ?? Math.max(0, ...ders.konular.map((k) => k.sira)) + 1,
      tahminiDk: sure === '' ? null : Number(sure),
      durum: mevcut?.durum ?? 'baslamadi',
      zayif,
    })
  }

  return (
    <form onSubmit={gonder} className="flex flex-col gap-4">
      <Alan etiket="Konu adı">
        <input
          required
          maxLength={120}
          value={ad}
          onChange={(o) => setAd(o.target.value)}
          className={GIRDI}
        />
      </Alan>
      <Alan etiket="Konunun tamamı kaç dakika sürer?">
        <input
          type="number"
          min={1}
          max={6000}
          step={1}
          inputMode="numeric"
          placeholder="Boşsa dersin ortalaması kullanılır"
          value={sure}
          onChange={(o) => setSure(o.target.value)}
          className={GIRDI}
        />
      </Alan>
      <label className="flex items-center gap-2.5 text-sm text-zinc-200">
        <input
          type="checkbox"
          checked={zayif}
          onChange={(o) => setZayif(o.target.checked)}
          className="size-4 accent-emerald-500"
        />
        Bu konuda zorlanıyorum
      </label>
      <FormAlti
        yukleniyor={yukleniyor}
        hata={gecersiz ?? hata}
        iptal={iptal}
        silIstegi={silIstegi}
      />
    </form>
  )
}
