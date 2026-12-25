import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'

import { cihazTuruAdi, kapsamMetni } from '../bilesenler/adlar.ts'
import { HataKutusu } from '../bilesenler/HataKutusu.tsx'
import { Modal } from '../bilesenler/Modal.tsx'
import type { CihazSatiri } from '../db/donustur.ts'
import { cihazIptalEt, cihazOlustur, type CihazTuru } from '../db/mutasyonlar.ts'
import { cihazlariGetir, SORGU_ANAHTARLARI } from '../db/sorgular.ts'

const TUR_ETIKETLERI: Record<CihazTuru, string> = {
  lively: 'Lively arkaplan (okuma + tik)',
  android: 'Android yardımcı (telefon / tablet)',
  heatmap: 'Heatmap (anahtarsız, kullanıcı oturumuyla yazar)',
}

const tarihMetni = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' }) : '—'

interface YeniAnahtar {
  ad: string
  anahtar: string
}

export function CihazlarSayfasi() {
  const queryClient = useQueryClient()
  const [ad, setAd] = useState('')
  const [tur, setTur] = useState<CihazTuru>('lively')
  const [yeniAnahtar, setYeniAnahtar] = useState<YeniAnahtar | null>(null)
  const [kopyalandi, setKopyalandi] = useState(false)
  const [kopyaHatasi, setKopyaHatasi] = useState(false)
  const [iptalEdilecek, setIptalEdilecek] = useState<CihazSatiri | null>(null)

  const sorgu = useQuery({ queryKey: SORGU_ANAHTARLARI.cihazlar, queryFn: cihazlariGetir })

  const yenile = () => queryClient.invalidateQueries({ queryKey: SORGU_ANAHTARLARI.cihazlar })

  const olusturMutasyon = useMutation({
    mutationFn: cihazOlustur,
    onSuccess: async (sonuc, girdi) => {
      setAd('')
      setKopyalandi(false)
      setKopyaHatasi(false)
      if (sonuc.anahtar) setYeniAnahtar({ ad: girdi.ad.trim(), anahtar: sonuc.anahtar })
      await yenile()
    },
  })

  const iptalMutasyon = useMutation({
    mutationFn: cihazIptalEt,
    onSuccess: async () => {
      setIptalEdilecek(null)
      await yenile()
    },
  })

  function gonder(olay: FormEvent<HTMLFormElement>) {
    olay.preventDefault()
    if (ad.trim() === '') return
    olusturMutasyon.mutate({ ad, tur })
  }

  async function kopyala() {
    if (!yeniAnahtar) return
    try {
      await navigator.clipboard.writeText(yeniAnahtar.anahtar)
      setKopyalandi(true)
      setKopyaHatasi(false)
    } catch {
      setKopyaHatasi(true)
    }
  }

  const cihazlar = sorgu.data ?? []
  const etkinler = cihazlar.filter((c) => c.iptal_edildi === null)
  const iptaller = cihazlar.filter((c) => c.iptal_edildi !== null)

  return (
    <section className="flex flex-col gap-5">
      <div>
        <h2 className="text-lg font-semibold text-zinc-100">Cihazlar</h2>
        <p className="text-sm text-zinc-400">
          Lively arkaplanı ve Android yardımcı için cihaz anahtarı üretirsin. Anahtar yalnızca
          oluşturulurken bir kez gösterilir. Android yardımcıda bu anahtarı ve Supabase proje
          adresini (örn. https://abc.supabase.co) Checkpaper uygulamasının eşleştirme alanına
          yapıştır; telefon ve tablet için ayrı cihaz oluştur.
        </p>
      </div>

      <HataKutusu hata={sorgu.error ?? olusturMutasyon.error ?? iptalMutasyon.error} />

      <form
        onSubmit={gonder}
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4"
      >
        <label className="flex min-w-40 flex-1 flex-col gap-1.5 text-sm">
          <span className="font-medium text-zinc-200">Cihaz adı</span>
          <input
            type="text"
            required
            maxLength={60}
            placeholder="Ör. Masaüstü Lively"
            value={ad}
            onChange={(o) => setAd(o.target.value)}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-emerald-500"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-zinc-200">Tür</span>
          <select
            value={tur}
            onChange={(o) => setTur(o.target.value as CihazTuru)}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
          >
            {(Object.keys(TUR_ETIKETLERI) as CihazTuru[]).map((t) => (
              <option key={t} value={t}>
                {TUR_ETIKETLERI[t]}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          disabled={olusturMutasyon.isPending}
          className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          {olusturMutasyon.isPending ? 'Oluşturuluyor…' : 'Cihaz ekle'}
        </button>
      </form>

      {sorgu.isPending && <p className="text-sm text-zinc-400">Cihazlar yükleniyor…</p>}

      {etkinler.length > 0 && (
        <ul className="flex flex-col gap-2.5">
          {etkinler.map((cihaz) => (
            <li
              key={cihaz.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4"
            >
              <div className="flex flex-col gap-0.5">
                <span className="font-medium text-zinc-100">{cihaz.ad}</span>
                <span className="text-xs text-zinc-400">
                  {cihazTuruAdi(cihaz.tur)} · kapsam: {kapsamMetni(cihaz.kapsam)}
                  {cihaz.anahtar_onek ? ` · ${cihaz.anahtar_onek}_…` : ''}
                </span>
                <span className="text-xs text-zinc-500">
                  Son görülme: {tarihMetni(cihaz.son_gorulme)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIptalEdilecek(cihaz)}
                className="rounded-lg border border-red-500/30 px-2.5 py-1 text-xs text-red-300 hover:bg-red-500/10"
              >
                İptal et
              </button>
            </li>
          ))}
        </ul>
      )}

      {!sorgu.isPending && etkinler.length === 0 && (
        <p className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 text-sm text-zinc-400">
          Etkin cihaz yok.
        </p>
      )}

      {iptaller.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium text-zinc-400">İptal edilmiş cihazlar</h3>
          <ul className="flex flex-col gap-1.5">
            {iptaller.map((cihaz) => (
              <li
                key={cihaz.id}
                className="rounded-lg border border-zinc-800/60 bg-zinc-900/30 px-3 py-2 text-xs text-zinc-500"
              >
                {cihaz.ad} · {cihaz.tur} · iptal: {tarihMetni(cihaz.iptal_edildi)}
              </li>
            ))}
          </ul>
        </div>
      )}

      <Modal acik={yeniAnahtar !== null} baslik="Cihaz anahtarı" kapat={() => setYeniAnahtar(null)}>
        {yeniAnahtar && (
          <div className="flex flex-col gap-4 text-sm text-zinc-300">
            <p>
              <strong>{yeniAnahtar.ad}</strong> için anahtar oluşturuldu. Bu pencere kapanınca
              anahtar bir daha gösterilmez; kaybedersen cihazı iptal edip yenisini oluşturman
              gerekir.
            </p>
            <code className="break-all rounded-lg border border-zinc-700 bg-zinc-950 p-3 font-mono text-xs text-emerald-300">
              {yeniAnahtar.anahtar}
            </code>
            {kopyalandi && <p className="text-xs text-emerald-300">Panoya kopyalandı.</p>}
            {kopyaHatasi && (
              <p className="text-xs text-amber-300">
                Otomatik kopyalama başarısız; anahtarı elle seçip kopyala.
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => void kopyala()}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400"
              >
                Kopyala
              </button>
              <button
                type="button"
                onClick={() => setYeniAnahtar(null)}
                className="rounded-lg border border-zinc-700 px-3.5 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
              >
                Kapat
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        acik={iptalEdilecek !== null}
        baslik="Cihazı iptal et"
        kapat={() => setIptalEdilecek(null)}
      >
        {iptalEdilecek && (
          <div className="flex flex-col gap-4 text-sm text-zinc-300">
            <p>
              <strong>{iptalEdilecek.ad}</strong> cihazının anahtarı kalıcı olarak iptal edilecek.
              Bu işlem geri alınamaz; cihaz bir sonraki istekte erişimini kaybeder. Cihaza ait
              geçmiş oturum verileri silinmez.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIptalEdilecek(null)}
                className="rounded-lg border border-zinc-700 px-3.5 py-2 text-sm text-zinc-300"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={iptalMutasyon.isPending}
                onClick={() => iptalMutasyon.mutate(iptalEdilecek.id)}
                className="rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-red-400 disabled:opacity-50"
              >
                {iptalMutasyon.isPending ? 'İptal ediliyor…' : 'Kalıcı olarak iptal et'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  )
}
