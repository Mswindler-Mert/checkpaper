import { ayarlariDogrula, gecerliGunMu, gunAnahtariYap, type Ayarlar } from '@checkpaper/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'

import { EntegrasyonFormu } from '../bilesenler/EntegrasyonFormu.tsx'
import { HataKutusu } from '../bilesenler/HataKutusu.tsx'
import { YedekKutusu } from '../bilesenler/YedekKutusu.tsx'
import { hataMesajiCoz } from '../db/hatalar.ts'
import { ayarlariKaydet } from '../db/mutasyonlar.ts'
import { SORGU_ANAHTARLARI } from '../db/sorgular.ts'

export function AyarlarSayfasi({
  mevcutAyarlar,
  satirVarMi,
}: {
  mevcutAyarlar: Ayarlar
  satirVarMi: boolean
}) {
  const queryClient = useQueryClient()
  const [gunBaslangici, setGunBaslangici] = useState(mevcutAyarlar.gunBaslangici)
  const [uyanikBaslangic, setUyanikBaslangic] = useState(mevcutAyarlar.uyanikBaslangic)
  const [uyanikBitis, setUyanikBitis] = useState(mevcutAyarlar.uyanikBitis)
  const [geceBaslangici, setGeceBaslangici] = useState(mevcutAyarlar.geceBaslangici)
  const [geceTasmasi, setGeceTasmasi] = useState(mevcutAyarlar.geceTasmasiBaslangic ?? '')
  const [dogrulamaHatasi, setDogrulamaHatasi] = useState<string | null>(null)
  const [kaydedildi, setKaydedildi] = useState(false)

  const mutasyon = useMutation({
    mutationFn: ayarlariKaydet,
    onSuccess: async () => {
      setKaydedildi(true)
      await queryClient.invalidateQueries({ queryKey: SORGU_ANAHTARLARI.ayarlar })
    },
  })

  function gonder(olay: FormEvent<HTMLFormElement>) {
    olay.preventDefault()
    setKaydedildi(false)

    const tasmaMetni = geceTasmasi.trim()
    if (tasmaMetni !== '' && !gecerliGunMu(tasmaMetni)) {
      setDogrulamaHatasi('Gece taşması başlangıcı geçerli bir tarih olmalıdır.')
      return
    }

    const aday: Ayarlar = {
      gunBaslangici: gunBaslangici.trim(),
      uyanikBaslangic: uyanikBaslangic.trim(),
      uyanikBitis: uyanikBitis.trim(),
      geceBaslangici: geceBaslangici.trim(),
      saatDilimi: mevcutAyarlar.saatDilimi,
      geceTasmasiBaslangic:
        mevcutAyarlar.geceTasmasiBaslangic === undefined
          ? undefined
          : tasmaMetni === ''
            ? null
            : gunAnahtariYap(tasmaMetni),
    }

    const hata = ayarlariDogrula(aday)
    if (hata) {
      setDogrulamaHatasi(hata)
      return
    }

    setDogrulamaHatasi(null)
    mutasyon.mutate(aday)
  }

  return (
    <section className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-semibold text-zinc-100">Ayarlar</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Gün sınırı gece yarısından sonraki çalışmaları önceki güne yazar (Heatmap ile aynı saat
          önerilir).
        </p>
        {!satirVarMi && (
          <p className="mt-2 text-xs text-amber-300/90">
            Şu an varsayılan değerler kullanılıyor; kaydettiğinizde hesabınıza özel ayar satırı
            oluşturulacak.
          </p>
        )}
      </div>

      <form
        onSubmit={gonder}
        className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-zinc-200">Gün başlangıcı (00:00 – 11:59)</span>
            <input
              type="text"
              inputMode="numeric"
              placeholder="04:00"
              required
              value={gunBaslangici}
              onChange={(o) => {
                setGunBaslangici(o.target.value)
                setKaydedildi(false)
              }}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 outline-none focus:border-emerald-500"
            />
            <span className="text-xs text-zinc-500">
              Ör. 04:00 seçilirse 00:00-03:59 arası dünün sayılır.
            </span>
          </label>

          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-zinc-200">
              Gece kuralı başlangıcı (12:00 – 23:59)
            </span>
            <input
              type="text"
              inputMode="numeric"
              placeholder="23:00"
              required
              value={geceBaslangici}
              onChange={(o) => {
                setGeceBaslangici(o.target.value)
                setKaydedildi(false)
              }}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 outline-none focus:border-emerald-500"
            />
            <span className="text-xs text-zinc-500">
              Gece sosyal medya hedefinin başlayacağı saat (varsayılan 23:00).
            </span>
          </label>

          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-zinc-200">Uyanık başlangıç saati</span>
            <input
              type="text"
              inputMode="numeric"
              placeholder="08:00"
              required
              value={uyanikBaslangic}
              onChange={(o) => {
                setUyanikBaslangic(o.target.value)
                setKaydedildi(false)
              }}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 outline-none focus:border-emerald-500"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-zinc-200">
              Uyanık bitiş saati (24:00 veya 01:00 gibi)
            </span>
            <input
              type="text"
              inputMode="numeric"
              placeholder="24:00"
              required
              value={uyanikBitis}
              onChange={(o) => {
                setUyanikBitis(o.target.value)
                setKaydedildi(false)
              }}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 outline-none focus:border-emerald-500"
            />
            <span className="text-xs text-zinc-500">
              &quot;Yolunda mısın&quot; temposu için kullanılır; gece yarısını geçebilir.
            </span>
          </label>

          {mevcutAyarlar.geceTasmasiBaslangic !== undefined && (
            <label className="flex flex-col gap-1.5 text-sm sm:col-span-2">
              <span className="font-medium text-zinc-200">
                Gece taşması başlangıcı (boş = kapalı)
              </span>
              <input
                type="date"
                value={geceTasmasi}
                onChange={(o) => {
                  setGeceTasmasi(o.target.value)
                  setKaydedildi(false)
                }}
                className="scheme-dark rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 outline-none focus:border-emerald-500"
              />
              <span className="text-xs text-zinc-500">
                Bu tarihten sonra, gün başlangıcını kesintisiz (en çok 45 dk arayla) geçen ders
                bloğu en geç 07:00&apos;ye kadar başladığı güne yazılır. Heatmap&apos;teki
                &quot;Gece taşması başlangıcı&quot; ayarıyla aynı olmalı. Geçmiş bir tarih seçersen
                o günlerin halkaları yeniden hesaplanır.
              </span>
            </label>
          )}
        </div>

        <div className="text-xs text-zinc-500">
          Saat dilimi: <span className="font-mono text-zinc-300">{mevcutAyarlar.saatDilimi}</span>
        </div>

        {dogrulamaHatasi && (
          <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {dogrulamaHatasi}
          </p>
        )}

        {mutasyon.error !== null && <HataKutusu hata={hataMesajiCoz(mutasyon.error)} />}

        {kaydedildi && (
          <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
            Ayarlar kaydedildi.
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={mutasyon.isPending}
            className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {mutasyon.isPending ? 'Kaydediliyor…' : 'Ayarları kaydet'}
          </button>
        </div>
      </form>

      <EntegrasyonFormu />

      <YedekKutusu saatDilimi={mevcutAyarlar.saatDilimi} />
    </section>
  )
}
