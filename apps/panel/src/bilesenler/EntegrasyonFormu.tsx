import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'

import { chessComKullaniciDogrula, type EntegrasyonAyarlari } from '../db/donustur.ts'
import { hataMesajiCoz } from '../db/hatalar.ts'
import { entegrasyonAyarlariniKaydet } from '../db/mutasyonlar.ts'
import { entegrasyonAyarlariniGetir, SORGU_ANAHTARLARI } from '../db/sorgular.ts'
import { HataKutusu } from './HataKutusu.tsx'

/** Chess.com kullanıcı adı ve Hevy senkron bayrağı (veriyi sunucudaki zamanlanmış çekici toplar). */
export function EntegrasyonFormu() {
  const sorgu = useQuery({
    queryKey: SORGU_ANAHTARLARI.entegrasyon,
    queryFn: entegrasyonAyarlariniGetir,
  })

  if (sorgu.isPending) {
    return <p className="text-sm text-zinc-400">Entegrasyon ayarları yükleniyor…</p>
  }
  if (sorgu.error !== null) {
    return <HataKutusu hata={hataMesajiCoz(sorgu.error)} tekrarDene={() => void sorgu.refetch()} />
  }
  return <EntegrasyonAlanlari mevcut={sorgu.data} />
}

function EntegrasyonAlanlari({ mevcut }: { mevcut: EntegrasyonAyarlari }) {
  const queryClient = useQueryClient()
  const [chessComKullanici, setChessComKullanici] = useState(mevcut.chessComKullanici)
  const [hevyEtkin, setHevyEtkin] = useState(mevcut.hevyEtkin)
  const [dogrulamaHatasi, setDogrulamaHatasi] = useState<string | null>(null)
  const [kaydedildi, setKaydedildi] = useState(false)

  const mutasyon = useMutation({
    mutationFn: entegrasyonAyarlariniKaydet,
    onSuccess: async () => {
      setKaydedildi(true)
      await queryClient.invalidateQueries({ queryKey: SORGU_ANAHTARLARI.entegrasyon })
    },
  })

  function gonder(olay: FormEvent<HTMLFormElement>) {
    olay.preventDefault()
    setKaydedildi(false)
    const hata = chessComKullaniciDogrula(chessComKullanici)
    if (hata) {
      setDogrulamaHatasi(hata)
      return
    }
    setDogrulamaHatasi(null)
    mutasyon.mutate({ chessComKullanici, hevyEtkin })
  }

  return (
    <form
      onSubmit={gonder}
      className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5"
    >
      <div>
        <h3 className="text-base font-semibold text-zinc-100">Entegrasyonlar</h3>
        <p className="mt-1 text-sm text-zinc-400">
          Veriler sunucuda 15 dakikada bir toplanır; bu ekran yalnızca hangi hesapların okunacağını
          belirler.
        </p>
      </div>

      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-zinc-200">Chess.com kullanıcı adı</span>
        <input
          type="text"
          autoComplete="off"
          spellCheck={false}
          placeholder="boş bırakırsan kapalı"
          maxLength={25}
          value={chessComKullanici}
          onChange={(o) => {
            setChessComKullanici(o.target.value)
            setKaydedildi(false)
          }}
          className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 outline-none focus:border-emerald-500"
        />
        <span className="text-xs text-zinc-500">
          Oynanan oyun sayısı &quot;Satranç oyun sayısı&quot; (<code>satranc_oyun</code>) hedefine
          yazılır; satranç süresi yalnızca Heatmap oturumlarından gelir.
        </span>
      </label>

      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          checked={hevyEtkin}
          onChange={(o) => {
            setHevyEtkin(o.target.checked)
            setKaydedildi(false)
          }}
          className="mt-0.5 size-4 accent-emerald-500"
        />
        <span className="flex flex-col gap-1">
          <span className="font-medium text-zinc-200">Hevy senkronu</span>
          <span className="text-xs text-zinc-500">
            Hevy Pro API anahtarı sunucuda tanımlıysa antrenmanlar ve sıradaki antrenman (Push →
            Pull → Bacak) otomatik gelir. Varsayılan kapalıdır; yalnızca sunucuda yetkilendirilmiş
            hesap için çalışır.
          </span>
        </span>
      </label>

      {dogrulamaHatasi && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {dogrulamaHatasi}
        </p>
      )}

      {mutasyon.error !== null && <HataKutusu hata={hataMesajiCoz(mutasyon.error)} />}

      {kaydedildi && (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          Entegrasyon ayarları kaydedildi.
        </p>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={mutasyon.isPending}
          className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {mutasyon.isPending ? 'Kaydediliyor…' : 'Entegrasyonları kaydet'}
        </button>
      </div>
    </form>
  )
}
