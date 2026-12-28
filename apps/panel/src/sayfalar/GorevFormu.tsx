import {
  gecerliGunMu,
  gorevDogrula,
  gunAnahtariYap,
  gunEkle,
  haftaBaslangici,
  sonTarihCoz,
  sonTarihYap,
  type Gorev,
  type GorevGirdisi,
  type GorevTekrari,
  type GorevZorlugu,
  type GunAnahtari,
} from '@checkpaper/core'
import { useState, type FormEvent } from 'react'

import { HataKutusu } from '../bilesenler/HataKutusu.tsx'
import { tarihMetni } from '../bilesenler/gorevMetni.ts'

type PlanTipi = 'gun' | 'hafta' | 'belirsiz'

function planTipiBul(plan: Pick<GorevGirdisi, 'gun' | 'hafta'>): PlanTipi {
  if (plan.gun) return 'gun'
  return plan.hafta ? 'hafta' : 'belirsiz'
}

export function GorevFormu({
  mevcutGorev,
  baslangicBaslik = '',
  baslangicIsAdi = '',
  baslangicPlani,
  mevcutIsAdlari,
  bugun,
  saatDilimi,
  yukleniyor,
  hata,
  kaydet,
  iptal,
  silIstegi,
}: {
  mevcutGorev?: Gorev
  baslangicBaslik?: string
  baslangicIsAdi?: string
  baslangicPlani?: Pick<GorevGirdisi, 'gun' | 'hafta'> | null
  mevcutIsAdlari: readonly string[]
  bugun: GunAnahtari
  saatDilimi: string
  yukleniyor: boolean
  hata?: unknown
  kaydet: (girdi: GorevGirdisi) => void
  iptal: () => void
  silIstegi?: () => void
}) {
  const buHaftaPzt = haftaBaslangici(bugun)
  const gelecekHaftaPzt = gunEkle(buHaftaPzt, 7)
  const baslangicSonTarih =
    mevcutGorev?.sonTarihMs !== null && mevcutGorev?.sonTarihMs !== undefined
      ? sonTarihCoz(mevcutGorev.sonTarihMs, saatDilimi)
      : null

  const ilkPlan = mevcutGorev ?? baslangicPlani ?? { gun: bugun, hafta: null }

  const [baslik, setBaslik] = useState(mevcutGorev?.baslik ?? baslangicBaslik)
  const [isAdi, setIsAdi] = useState(mevcutGorev?.isAdi ?? baslangicIsAdi)
  const [aciklama, setAciklama] = useState(mevcutGorev?.aciklama ?? '')
  const [planTipi, setPlanTipi] = useState<PlanTipi>(planTipiBul(ilkPlan))
  const [gun, setGun] = useState<string>(ilkPlan.gun ?? bugun)
  const [hafta, setHafta] = useState<GunAnahtari>(ilkPlan.hafta ?? buHaftaPzt)
  const [sonTarihGun, setSonTarihGun] = useState<string>(baslangicSonTarih?.tarih ?? '')
  const [sonTarihSaat, setSonTarihSaat] = useState<string>(baslangicSonTarih?.saat ?? '')
  const [tahminiMetin, setTahminiMetin] = useState(
    mevcutGorev?.tahminiDk !== null && mevcutGorev?.tahminiDk !== undefined
      ? String(mevcutGorev.tahminiDk)
      : '',
  )
  const [zorluk, setZorluk] = useState<GorevZorlugu | ''>(mevcutGorev?.zorluk ?? '')
  const [tekrar, setTekrar] = useState<GorevTekrari | null>(mevcutGorev?.tekrar ?? null)
  const [dogrulamaHatasi, setDogrulamaHatasi] = useState<string | null>(null)

  const ozelMevcutHafta =
    mevcutGorev?.hafta && mevcutGorev.hafta !== buHaftaPzt && mevcutGorev.hafta !== gelecekHaftaPzt
      ? mevcutGorev.hafta
      : null

  function gonder(olay: FormEvent<HTMLFormElement>) {
    olay.preventDefault()

    let secilenGun: GunAnahtari | null = null
    let secilenHafta: GunAnahtari | null = null

    if (planTipi === 'gun') {
      if (!gecerliGunMu(gun)) {
        setDogrulamaHatasi('Geçerli bir gün seçin.')
        return
      }
      secilenGun = gunAnahtariYap(gun)
    } else if (planTipi === 'hafta') {
      secilenHafta = hafta
    }

    let sonTarihMs: number | null = null
    if (sonTarihGun.trim() !== '') {
      if (!gecerliGunMu(sonTarihGun)) {
        setDogrulamaHatasi('Geçerli bir son tarih seçin.')
        return
      }
      const saat = sonTarihSaat.trim() || '23:59'
      sonTarihMs = sonTarihYap(gunAnahtariYap(sonTarihGun), saat, saatDilimi)
    }

    let tahminiDk: number | null = null
    if (tahminiMetin.trim() !== '') {
      const sayi = Number(tahminiMetin.trim())
      if (!Number.isInteger(sayi)) {
        setDogrulamaHatasi('Tahmini süre tam sayı olmalıdır.')
        return
      }
      tahminiDk = sayi
    }

    const girdi: GorevGirdisi = {
      baslik: baslik.trim(),
      isAdi: isAdi.trim(),
      aciklama,
      gun: secilenGun,
      hafta: secilenHafta,
      sonTarihMs,
      tahminiDk,
      zorluk: zorluk === '' ? null : zorluk,
      tekrar: planTipi === 'hafta' && tekrar === 'gunluk' ? null : tekrar,
    }

    const gecersiz = gorevDogrula(girdi)
    if (gecersiz) {
      setDogrulamaHatasi(gecersiz)
      return
    }

    setDogrulamaHatasi(null)
    kaydet(girdi)
  }

  return (
    <form onSubmit={gonder} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-zinc-200">Başlık *</span>
        <input
          type="text"
          required
          maxLength={120}
          placeholder="Ne yapacaksın?"
          value={baslik}
          onChange={(o) => setBaslik(o.target.value)}
          className="min-h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-emerald-500"
        />
      </label>

      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-zinc-200">Ait olduğu iş</span>
        <input
          type="text"
          maxLength={60}
          list="gorev-is-adlari"
          placeholder="Ör. ML projesi"
          value={isAdi}
          onChange={(o) => setIsAdi(o.target.value)}
          className="min-h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-emerald-500"
        />
        <datalist id="gorev-is-adlari">
          {mevcutIsAdlari.map((ad) => (
            <option key={ad} value={ad} />
          ))}
        </datalist>
      </label>

      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-zinc-200">Açıklama</span>
        <textarea
          rows={5}
          maxLength={4000}
          placeholder="Notlar, bağlantılar veya sekmeyle ayrılmış tablo…"
          value={aciklama}
          onChange={(o) => setAciklama(o.target.value)}
          className="min-h-28 resize-y rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-emerald-500"
        />
      </label>

      <div className="flex flex-col gap-2 text-sm">
        <span className="font-medium text-zinc-200">Ne zaman</span>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { deger: 'gun', etiket: 'Gün' },
              { deger: 'hafta', etiket: 'Hafta' },
              { deger: 'belirsiz', etiket: 'Belirsiz' },
            ] as const
          ).map((secenek) => {
            const secili = planTipi === secenek.deger
            return (
              <button
                key={secenek.deger}
                type="button"
                onClick={() => {
                  setPlanTipi(secenek.deger)
                  if (secenek.deger === 'hafta' && tekrar === 'gunluk') {
                    setTekrar(null)
                  }
                }}
                className={`min-h-10 rounded-lg border px-3 py-2 text-sm font-medium transition ${
                  secili
                    ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700'
                }`}
              >
                {secenek.etiket}
              </button>
            )
          })}
        </div>

        {planTipi === 'gun' && (
          <input
            type="date"
            aria-label="Planlanan gün"
            value={gun}
            onChange={(o) => setGun(o.target.value)}
            className="scheme-dark min-h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-emerald-500"
          />
        )}

        {planTipi === 'hafta' && (
          <select
            aria-label="Planlanan hafta"
            value={hafta}
            onChange={(o) => setHafta(gunAnahtariYap(o.target.value))}
            className="min-h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-emerald-500"
          >
            {ozelMevcutHafta && (
              <option value={ozelMevcutHafta}>{tarihMetni(ozelMevcutHafta)} haftası</option>
            )}
            <option value={buHaftaPzt}>Bu hafta</option>
            <option value={gelecekHaftaPzt}>Gelecek hafta</option>
          </select>
        )}
      </div>

      <div className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-zinc-200">Son tarih</span>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            type="date"
            aria-label="Son tarih günü"
            value={sonTarihGun}
            onChange={(o) => {
              setSonTarihGun(o.target.value)
              if (o.target.value === '') setSonTarihSaat('')
            }}
            className="scheme-dark min-h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-emerald-500"
          />
          <input
            type="time"
            aria-label="Son tarih saati"
            disabled={sonTarihGun === ''}
            value={sonTarihSaat}
            onChange={(o) => setSonTarihSaat(o.target.value)}
            className="scheme-dark min-h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-emerald-500 disabled:opacity-50"
          />
        </div>
      </div>

      <div className="flex flex-col gap-2 text-sm">
        <span className="font-medium text-zinc-200">Tekrar</span>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { deger: null, etiket: 'Yok' },
              { deger: 'gunluk', etiket: 'Her gün' },
              { deger: 'haftalik', etiket: 'Her hafta' },
            ] as const
          ).map((secenek) => {
            const secili = tekrar === secenek.deger
            const engelli = secenek.deger === 'gunluk' && planTipi === 'hafta'
            return (
              <button
                key={secenek.deger ?? 'yok'}
                type="button"
                disabled={engelli}
                onClick={() => setTekrar(secenek.deger)}
                className={`min-h-10 rounded-lg border px-2 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  secili
                    ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700'
                }`}
              >
                {secenek.etiket}
              </button>
            )
          })}
        </div>
        {tekrar !== null && planTipi === 'belirsiz' && sonTarihGun.trim() === '' && (
          <p role="alert" className="text-xs text-amber-300">
            Tekrar için bir gün, hafta veya son tarih seçmelisin.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-zinc-200">Tahmini süre (dk)</span>
          <input
            type="number"
            min={1}
            max={6000}
            step={1}
            inputMode="numeric"
            placeholder="Ör. 45"
            value={tahminiMetin}
            onChange={(o) => setTahminiMetin(o.target.value)}
            className="min-h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 outline-none focus:border-emerald-500"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-zinc-200">Zorluk</span>
          <select
            value={zorluk}
            onChange={(o) => setZorluk(o.target.value as GorevZorlugu | '')}
            className="min-h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-emerald-500"
          >
            <option value="">Seçilmedi</option>
            <option value="kolay">Kolay</option>
            <option value="orta">Orta</option>
            <option value="zor">Zor</option>
          </select>
        </label>
      </div>

      {dogrulamaHatasi && (
        <p
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300"
        >
          {dogrulamaHatasi}
        </p>
      )}

      <HataKutusu hata={hata} />

      <div className="mt-1 flex items-center justify-between gap-2">
        <div>
          {mevcutGorev && silIstegi && (
            <button
              type="button"
              onClick={silIstegi}
              className="min-h-10 rounded-lg border border-red-500/30 px-4 py-2 text-sm text-red-300 hover:bg-red-500/10"
            >
              Sil
            </button>
          )}
        </div>
        <div className="flex gap-2">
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
            {yukleniyor ? 'Kaydediliyor…' : mevcutGorev ? 'Güncelle' : 'Ekle'}
          </button>
        </div>
      </div>
    </form>
  )
}
