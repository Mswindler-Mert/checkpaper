import { gunEkle, type Ayarlar, type GorevGirdisi, type GunAnahtari } from '@checkpaper/core'
import { onlineManager } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'

import { useCevrimici } from '../kancalar/useCevrimici.ts'
import { useGorevMutasyonlari } from '../kancalar/useGorevMutasyonlari.ts'
import { HataKutusu } from './HataKutusu.tsx'
import {
  hizliGirdi,
  hizliPlan,
  type GorevPlani,
  type HizliGun,
  type HizliSecim,
} from './hizliGorev.ts'

const GUNLER: readonly { deger: HizliGun; etiket: string }[] = [
  { deger: 'bugun', etiket: 'Bugün' },
  { deger: 'yarin', etiket: 'Yarın' },
  { deger: 'hafta', etiket: 'Bu hafta' },
  { deger: 'gun', etiket: 'Başka gün' },
]
const SURELER = [25, 45, 60] as const

const hapSinifi = (secili: boolean) =>
  `min-h-11 rounded-xl px-3.5 text-sm font-semibold transition-colors ${
    secili ? 'bg-white text-gok' : 'bg-gece-800 text-gece-200 hover:bg-gece-700'
  }`

function Hap({
  secili,
  onClick,
  children,
}: {
  secili: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button type="button" aria-pressed={secili} onClick={onClick} className={hapSinifi(secili)}>
      {children}
    </button>
  )
}

/** Yeni görev: bir satır yazı ve hazır seçenekler. Seçenekler kutuya dokununca açılır. */
export function HizliEkle({
  bugun,
  ayarlar,
  dersler,
  ayrintiliAc,
}: {
  bugun: GunAnahtari
  ayarlar: Ayarlar
  dersler: readonly string[]
  ayrintiliAc?: (baslik: string, plan: GorevPlani | null) => void
}) {
  const { olustur } = useGorevMutasyonlari()
  const cevrimici = useCevrimici()
  // `isPending` ekrana bir çizim sonra yansır; aynı anda gelen ikinci gönderimi bu kilit durdurur.
  const ekleniyor = useRef(false)
  const baslikRef = useRef<HTMLInputElement>(null)
  const [acik, setAcik] = useState(false)
  const [secim, setSecim] = useState<HizliSecim>(() => bosSecim(bugun))
  const degistir = (alanlar: Partial<HizliSecim>) => setSecim((s) => ({ ...s, ...alanlar }))

  useEffect(() => {
    if (secim.baslik === '' || !cevrimici) ekleniyor.current = false
  }, [secim.baslik, cevrimici])

  const kilitli = olustur.isPending && (!olustur.isPaused || cevrimici)

  function gonder(olay: FormEvent<HTMLFormElement>) {
    olay.preventDefault()
    const girdi: GorevGirdisi | null = hizliGirdi(secim, bugun, ayarlar)
    if (!girdi || ekleniyor.current) return
    ekleniyor.current = true
    const temizle = () => {
      // Gün seçimi kalır: art arda aynı güne iş yazmak kolay olsun.
      degistir({ baslik: '', saat: '', dk: null, ders: '' })
      baslikRef.current?.focus()
    }
    if (!onlineManager.isOnline()) {
      olustur.mutate(girdi)
      temizle()
      return
    }
    olustur.mutate(girdi, {
      onSuccess: temizle,
      onSettled: () => {
        ekleniyor.current = false
      },
    })
  }

  return (
    <form onSubmit={gonder} className="flex flex-col gap-3">
      <div className="flex gap-2.5">
        <input
          ref={baslikRef}
          type="text"
          maxLength={120}
          placeholder="Yeni görev yaz"
          aria-label="Yeni görev"
          value={secim.baslik}
          onFocus={() => setAcik(true)}
          onChange={(o) => degistir({ baslik: o.target.value })}
          className="min-h-12 min-w-0 flex-1 rounded-xl bg-gece-950 px-4 text-gece-100"
        />
        <button
          type="submit"
          disabled={kilitli || secim.baslik.trim() === ''}
          className="dugme-isik min-h-12 rounded-xl px-5"
        >
          Ekle
        </button>
      </div>

      {(acik || secim.baslik !== '') && (
        <div className="flex flex-wrap items-center gap-2">
          {GUNLER.map((g) => (
            <Hap
              key={g.deger}
              secili={secim.gun === g.deger}
              onClick={() =>
                degistir({ gun: g.deger, ...(g.deger === 'hafta' ? { saat: '' } : {}) })
              }
            >
              {g.etiket}
            </Hap>
          ))}
          {secim.gun === 'gun' && (
            <input
              type="date"
              required
              min={bugun}
              aria-label="Görevin günü"
              value={secim.tarih}
              onChange={(o) => degistir({ tarih: o.target.value })}
              className="scheme-dark min-h-11 rounded-xl bg-gece-950 px-3 text-sm"
            />
          )}
          <span aria-hidden="true" className="mx-1 hidden h-6 w-0.5 bg-gece-800 sm:block" />
          {SURELER.map((dk) => (
            <Hap
              key={dk}
              secili={secim.dk === dk}
              onClick={() => degistir({ dk: secim.dk === dk ? null : dk })}
            >
              {dk} dk
            </Hap>
          ))}
          {secim.gun !== 'hafta' && (
            <label className="flex min-h-11 items-center gap-2 rounded-xl bg-gece-800 px-3.5 text-sm font-semibold text-gece-200">
              Saat
              <input
                type="time"
                aria-label="En geç saat"
                value={secim.saat}
                onChange={(o) => degistir({ saat: o.target.value })}
                className="scheme-dark bg-transparent font-semibold"
              />
            </label>
          )}
          {dersler.length > 0 && (
            <select
              aria-label="Ders ya da iş"
              value={secim.ders}
              onChange={(o) => degistir({ ders: o.target.value })}
              className={`max-w-48 ${hapSinifi(secim.ders !== '')}`}
            >
              <option value="">Ders seç</option>
              {dersler.map((ad) => (
                <option key={ad} value={ad}>
                  {ad}
                </option>
              ))}
            </select>
          )}
          {ayrintiliAc && (
            <button
              type="button"
              onClick={() => ayrintiliAc(secim.baslik.trim(), hizliPlan(secim, bugun))}
              className="min-h-11 rounded-xl px-3 text-sm font-semibold text-isik-300 underline-offset-4 hover:underline"
            >
              Ayrıntılı ekle
            </button>
          )}
        </div>
      )}
      <HataKutusu hata={olustur.error} />
    </form>
  )
}

function bosSecim(bugun: GunAnahtari): HizliSecim {
  return { baslik: '', gun: 'bugun', tarih: gunEkle(bugun, 1), saat: '', dk: null, ders: '' }
}
