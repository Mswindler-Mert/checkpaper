import { gunAnahtari } from '@checkpaper/core'
import { useMutation } from '@tanstack/react-query'

import { yedekVerisiniGetir } from '../db/sorgular.ts'
import { yedekOlustur, yedekOzeti } from '../db/yedek.ts'
import { HataKutusu } from './HataKutusu.tsx'

async function yedegiIndir(saatDilimi: string): Promise<string> {
  const simdi = new Date()
  const yedek = yedekOlustur(await yedekVerisiniGetir(), simdi)
  const adres = URL.createObjectURL(new Blob([JSON.stringify(yedek)], { type: 'application/json' }))
  const bag = document.createElement('a')
  bag.href = adres
  // Dosya adında takvim günü yazar (gün sınırı 00:00).
  bag.download = `checkpaper-yedek-${gunAnahtari(simdi, '00:00', saatDilimi)}.json`
  bag.click()
  URL.revokeObjectURL(adres)
  return yedekOzeti(yedek)
}

/** Bütün veriyi tek JSON dosyası olarak indirir (geri yükleme yok; dosya hiçbir yere yüklenmez). */
export function YedekKutusu({ saatDilimi }: { saatDilimi: string }) {
  const mutasyon = useMutation({ mutationFn: () => yedegiIndir(saatDilimi) })

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
      <div>
        <h3 className="text-base font-semibold text-zinc-100">Yedek</h3>
        <p className="mt-1 text-sm text-zinc-400">
          Ayarların, hedeflerin, görevlerin, derslerin, işaretlerin, günlük metriklerin ve bütün
          oturumların tek JSON dosyası olarak iner. Cihaz anahtarları dosyaya girmez. Dosyayı panele
          geri yükleme henüz yok.
        </p>
      </div>

      {mutasyon.error !== null && <HataKutusu hata={mutasyon.error} />}

      {mutasyon.isSuccess && (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          Yedek indirildi: {mutasyon.data}.
        </p>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => mutasyon.mutate()}
          disabled={mutasyon.isPending}
          className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {mutasyon.isPending ? 'Hazırlanıyor…' : 'Yedeği indir'}
        </button>
      </div>
    </div>
  )
}
