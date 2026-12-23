import {
  gunEkle,
  haftaBaslangici,
  haftalikOzetHesapla,
  type Girdi,
  type GunAnahtari,
} from '@checkpaper/core'
import { useEffect, useMemo, useRef, useState } from 'react'

import { AnalizPanosu } from '../bilesenler/AnalizPanosu.tsx'
import { KART_GENISLIK, KART_YUKSEKLIK, ozetKartiniCiz } from '../bilesenler/ozetKarti.ts'
import { haftaAraligiMetni } from '../bilesenler/ozetMetni.ts'

function pngBlobu(tuval: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((coz) => tuval.toBlob((blob) => coz(blob), 'image/png'))
}

/** Haftalık özet kartı (Instagram story boyutu): önizleme, PNG indirme ve paylaşma. */
export function OzetSayfasi({ girdi, bugun }: { girdi: Girdi; bugun: GunAnahtari }) {
  const [haftaGunu, setHaftaGunu] = useState<GunAnahtari>(bugun)
  const [durum, setDurum] = useState<string | null>(null)
  const tuval = useRef<HTMLCanvasElement>(null)

  const ozet = useMemo(
    () => haftalikOzetHesapla(girdi, haftaGunu, bugun),
    [girdi, haftaGunu, bugun],
  )
  const buHaftaPazartesi = haftaBaslangici(bugun)

  useEffect(() => {
    const el = tuval.current
    const ctx = el?.getContext('2d')
    if (!ctx) return
    ozetKartiniCiz(ctx, ozet)
  }, [ozet])

  const dosyaAdi = `checkpaper-hafta-${ozet.haftaBaslangici}.png`

  async function indir() {
    const el = tuval.current
    if (!el) return
    const blob = await pngBlobu(el)
    if (!blob) {
      setDurum('Görsel oluşturulamadı.')
      return
    }
    const adres = URL.createObjectURL(blob)
    const bag = document.createElement('a')
    bag.href = adres
    bag.download = dosyaAdi
    bag.click()
    URL.revokeObjectURL(adres)
    setDurum('PNG indirildi.')
  }

  async function paylas() {
    const el = tuval.current
    if (!el) return
    const blob = await pngBlobu(el)
    if (!blob) return
    const dosya = new File([blob], dosyaAdi, { type: 'image/png' })
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [dosya] })) {
      try {
        await navigator.share({ files: [dosya], title: 'Checkpaper haftalık özet' })
        setDurum(null)
      } catch (hata) {
        // Kullanıcı paylaşım penceresini kapatırsa AbortError gelir; hata sayılmaz.
        if (!(hata instanceof DOMException && hata.name === 'AbortError')) {
          setDurum('Paylaşılamadı; PNG olarak indirebilirsin.')
        }
      }
    } else {
      setDurum('Bu tarayıcı dosya paylaşmayı desteklemiyor; PNG olarak indir.')
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-zinc-400">
          Haftalık özet · {haftaAraligiMetni(ozet.haftaBaslangici, ozet.haftaSonu)}
        </h2>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setHaftaGunu(gunEkle(ozet.haftaBaslangici, -7))}
            className="rounded-lg border border-zinc-800 px-3 py-1.5 text-sm text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-900"
          >
            ‹ Önceki hafta
          </button>
          <button
            type="button"
            disabled={ozet.haftaBaslangici >= buHaftaPazartesi}
            onClick={() => setHaftaGunu(gunEkle(ozet.haftaBaslangici, 7))}
            className="rounded-lg border border-zinc-800 px-3 py-1.5 text-sm text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-900 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Sonraki hafta ›
          </button>
        </div>
      </div>

      {/* Önizleme: oran (9:16) bozulmadan hem genişlikle hem de ekran yüksekliğinin %78'iyle sınırlı;
          indirilen PNG yine tam 1080×1920. */}
      <div
        className="mx-auto overflow-hidden rounded-2xl border border-zinc-800"
        style={{ width: 'min(100%, 26rem, calc(78vh * 9 / 16))' }}
      >
        <canvas
          ref={tuval}
          width={KART_GENISLIK}
          height={KART_YUKSEKLIK}
          aria-label="Haftalık özet kartı"
          className="block h-auto w-full"
        />
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => void indir()}
          className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400"
        >
          PNG indir
        </button>
        <button
          type="button"
          onClick={() => void paylas()}
          className="rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-200 transition hover:bg-zinc-900"
        >
          Paylaş
        </button>
      </div>
      <p className="text-center text-xs text-zinc-500" role="status">
        {durum ??
          'Kart 1080×1920 (story boyutu). Verin yalnızca bu tarayıcıda çizilir, hiçbir yere yüklenmez.'}
      </p>

      <AnalizPanosu girdi={girdi} bugun={bugun} />
    </section>
  )
}
