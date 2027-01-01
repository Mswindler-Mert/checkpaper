import {
  dersRaporuCoz,
  dersRaporuKarsilastir,
  type Ders,
  type DersDegisikligi,
  type KonuDegisikligi,
} from '@checkpaper/core'
import { useMemo, useState } from 'react'

import { HataKutusu } from '../bilesenler/HataKutusu.tsx'
import { dersTarihMetni, KONU_DURUMU_ETIKETLERI } from '../bilesenler/dersMetni.ts'
import { sureMetni } from '../bilesenler/gorevMetni.ts'

function konuFarki({ konu, onceki }: KonuDegisikligi): string {
  const sure = konu.tahminiDk === null ? 'süre yok' : sureMetni(konu.tahminiDk)
  if (!onceki) return `${sure} · ${KONU_DURUMU_ETIKETLERI[konu.durum]}`
  const farklar: string[] = []
  if (onceki.ad !== konu.ad) farklar.push(`adı "${onceki.ad}" idi`)
  if (onceki.tahminiDk !== konu.tahminiDk) {
    farklar.push(
      `${onceki.tahminiDk === null ? 'süre yok' : sureMetni(onceki.tahminiDk)} → ${sure}`,
    )
  }
  if (onceki.durum !== konu.durum) {
    farklar.push(`${KONU_DURUMU_ETIKETLERI[onceki.durum]} → ${KONU_DURUMU_ETIKETLERI[konu.durum]}`)
  }
  if (onceki.zayif !== konu.zayif) farklar.push(konu.zayif ? 'zorlanıyorum' : 'artık zorlanmıyorum')
  return farklar.join(' · ')
}

function DersFarki({ fark, saatDilimi }: { fark: DersDegisikligi; saatDilimi: string }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3 text-sm">
      <p className="font-medium text-zinc-100">
        {fark.ders.ad}
        {!fark.mevcut && <span className="ml-2 text-xs text-emerald-300">yeni ders</span>}
      </p>
      {fark.dersDegisti && (
        <p className="mt-0.5 text-xs text-zinc-400">
          {dersTarihMetni(fark.ders, saatDilimi)}
          {fark.ders.kapsamBelli ? '' : ' · kapsam belli değil'}
        </p>
      )}
      {!fark.dersDegisti && fark.konular.length === 0 && (
        <p className="mt-0.5 text-xs text-zinc-400">Değişiklik yok.</p>
      )}
      <ul className="mt-2 flex flex-col gap-1">
        {fark.konular.map((k) => (
          <li key={k.konu.kod} className="flex flex-wrap gap-x-2 text-xs text-zinc-300">
            <span className={k.tur === 'yeni' ? 'text-emerald-300' : 'text-amber-300'}>
              {k.tur === 'yeni' ? 'Yeni' : 'Değişti'}
            </span>
            <span className="text-zinc-100">{k.konu.ad}</span>
            <span className="text-zinc-400">{konuFarki(k)}</span>
          </li>
        ))}
      </ul>
      {fark.geriAlinmayan.length > 0 && (
        <p className="mt-2 text-xs text-amber-300">
          Raporda daha geride görünüyor, kayıtlı durum korunacak: {fark.geriAlinmayan.join(', ')}
        </p>
      )}
    </div>
  )
}

/** Sohbetten gelen raporu yapıştırma ve uygulamadan önce farkı gösterme. */
export function RaporKutusu({
  dersler,
  saatDilimi,
  yukleniyor,
  hata,
  uygula,
}: {
  dersler: readonly Ders[]
  saatDilimi: string
  yukleniyor: boolean
  hata: unknown
  uygula: (farklar: readonly DersDegisikligi[]) => void
}) {
  const [metin, setMetin] = useState('')
  const sonuc = useMemo(
    () => (metin.trim() === '' ? null : dersRaporuCoz(metin, saatDilimi)),
    [metin, saatDilimi],
  )
  const farklar = useMemo(
    () => (sonuc?.tamam ? sonuc.raporlar.map((r) => dersRaporuKarsilastir(r, dersler)) : []),
    [sonuc, dersler],
  )
  const degisenler = farklar.filter((f) => f.dersDegisti || f.konular.length > 0)

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-zinc-400">
        Sohbetin verdiği raporu olduğu gibi yapıştır. Kaydetmeden önce neyin değişeceğini burada
        görürsün.
      </p>
      <textarea
        aria-label="Ders raporu"
        rows={9}
        value={metin}
        onChange={(o) => setMetin(o.target.value)}
        placeholder={'[DERS]\nders: numeric | Numeric\n…\n[/DERS]'}
        className="resize-y rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-emerald-500"
      />
      {sonuc && !sonuc.tamam && (
        <ul
          role="alert"
          className="flex flex-col gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300"
        >
          {sonuc.hatalar.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      )}
      {farklar.map((f) => (
        <DersFarki key={f.ders.kod} fark={f} saatDilimi={saatDilimi} />
      ))}
      <HataKutusu hata={hata} />
      <button
        type="button"
        disabled={yukleniyor || degisenler.length === 0}
        onClick={() => uygula(degisenler)}
        className="min-h-10 self-end rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
      >
        {yukleniyor ? 'Kaydediliyor…' : 'Kaydet'}
      </button>
    </div>
  )
}
