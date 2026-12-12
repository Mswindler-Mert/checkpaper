import {
  esikleriDogrula,
  gecerliSurum,
  METRIK_DESENI,
  METRIK_KAYITLARI,
  metrikBilgisi,
  metrikBirimEtiketi,
  TUM_HAFTA_GUNLERI,
  type GunAnahtari,
  type Hedef,
  type HedefSurumu,
  type Periyot,
  type Yon,
} from '@checkpaper/core'
import { useState, type FormEvent } from 'react'

import { ondalikSayiCoz } from '../db/donustur.ts'

const GUN_KISALTMALARI: readonly { gun: number; ad: string }[] = [
  { gun: 1, ad: 'Pzt' },
  { gun: 2, ad: 'Sal' },
  { gun: 3, ad: 'Çar' },
  { gun: 4, ad: 'Per' },
  { gun: 5, ad: 'Cum' },
  { gun: 6, ad: 'Cmt' },
  { gun: 7, ad: 'Paz' },
]

export interface HedefFormDegerleri {
  baslik: string
  metrik: string
  periyot: Periyot
  yon: Yon
  tamEsik: number
  bronzEsik: number | null
  aktifGunler: number[]
  arkaplandaGoster: boolean
}

export function HedefFormu({
  mevcutHedef,
  surumler,
  bugun,
  yukleniyor,
  kaydet,
  iptal,
}: {
  mevcutHedef?: Hedef
  surumler: readonly HedefSurumu[]
  bugun: GunAnahtari
  yukleniyor: boolean
  kaydet: (degerler: HedefFormDegerleri) => void
  iptal: () => void
}) {
  const aktifSurum = mevcutHedef ? gecerliSurum(surumler, bugun) : undefined
  const baslangicMetrik = mevcutHedef?.metrik ?? 'adim'

  const [baslik, setBaslik] = useState(mevcutHedef?.baslik ?? '')
  const [metrikSecimi, setMetrikSecimi] = useState(
    metrikBilgisi(baslangicMetrik) ? baslangicMetrik : '__ozel__',
  )
  const [ozelMetrik, setOzelMetrik] = useState(
    metrikBilgisi(baslangicMetrik) ? '' : baslangicMetrik,
  )
  const [periyot, setPeriyot] = useState<Periyot>(mevcutHedef?.periyot ?? 'gunluk')
  const [yon, setYon] = useState<Yon>(mevcutHedef?.yon ?? 'en_az')
  const [girisBirimi, setGirisBirimi] = useState<'temel' | 'saat'>('temel')
  const [tamMetin, setTamMetin] = useState(
    aktifSurum !== undefined ? String(aktifSurum.tamEsik) : '1',
  )
  const [bronzMetin, setBronzMetin] = useState(
    aktifSurum?.bronzEsik !== null && aktifSurum?.bronzEsik !== undefined
      ? String(aktifSurum.bronzEsik)
      : '',
  )
  const [aktifGunler, setAktifGunler] = useState<number[]>(
    aktifSurum ? [...aktifSurum.aktifGunler] : [...TUM_HAFTA_GUNLERI],
  )
  const [arkaplandaGoster, setArkaplandaGoster] = useState(mevcutHedef?.arkaplandaGoster ?? true)
  const [hata, setHata] = useState<string | null>(null)

  const etkinMetrik = metrikSecimi === '__ozel__' ? ozelMetrik.trim() : metrikSecimi
  const tanim = metrikBilgisi(etkinMetrik)
  const dakikaMi = tanim?.birim === 'dk'
  const temelBirim = metrikBirimEtiketi(etkinMetrik)

  function metrikDegistir(yeniSecim: string) {
    setMetrikSecimi(yeniSecim)
    const yeniTanim = metrikBilgisi(yeniSecim)
    if (yeniTanim && !mevcutHedef) {
      setPeriyot(yeniTanim.onerilenPeriyot)
      setYon(yeniTanim.onerilenYon)
      if (yeniTanim.yalnizcaTik) {
        setTamMetin('1')
        setBronzMetin('')
      }
      if (yeniTanim.birim !== 'dk') {
        setGirisBirimi('temel')
      }
    }
  }

  function gunDegistir(gunNo: number) {
    setAktifGunler((onceki) =>
      onceki.includes(gunNo)
        ? onceki.filter((g) => g !== gunNo)
        : [...onceki, gunNo].sort((a, b) => a - b),
    )
  }

  function gonder(olay: FormEvent<HTMLFormElement>) {
    olay.preventDefault()
    const temizBaslik = baslik.trim()
    if (temizBaslik.length < 1 || temizBaslik.length > 80) {
      setHata('Başlık 1 ile 80 karakter arasında olmalıdır.')
      return
    }

    if (!METRIK_DESENI.test(etkinMetrik)) {
      setHata('Metrik kodu yalnızca küçük harf, rakam ve _ : . karakterlerinden oluşmalıdır.')
      return
    }

    const carpan = dakikaMi && girisBirimi === 'saat' ? 60 : 1
    const hamTam = ondalikSayiCoz(tamMetin)
    if (hamTam === null) {
      setHata('Tam eşik için geçerli bir sayı girin (ör. 10000 veya 3,5).')
      return
    }
    const tamEsik = Math.round(hamTam * carpan * 100) / 100

    let bronzEsik: number | null = null
    if (bronzMetin.trim() !== '') {
      const hamBronz = ondalikSayiCoz(bronzMetin)
      if (hamBronz === null) {
        setHata('Bronz eşik için geçerli bir sayı girin veya boş bırakın.')
        return
      }
      bronzEsik = Math.round(hamBronz * carpan * 100) / 100
    }

    const esikHatasi = esikleriDogrula(yon, tamEsik, bronzEsik)
    if (esikHatasi) {
      setHata(esikHatasi)
      return
    }

    if (periyot === 'gunluk' && aktifGunler.length === 0) {
      setHata('Günlük hedef için en az bir aktif gün seçilmelidir.')
      return
    }

    setHata(null)
    kaydet({
      baslik: temizBaslik,
      metrik: etkinMetrik,
      periyot,
      yon,
      tamEsik,
      bronzEsik,
      aktifGunler: periyot === 'gunluk' ? aktifGunler : [...TUM_HAFTA_GUNLERI],
      arkaplandaGoster,
    })
  }

  const siraliSurumler = [...surumler].sort((a, b) =>
    a.gecerliBaslangic < b.gecerliBaslangic ? 1 : -1,
  )

  return (
    <form onSubmit={gonder} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-medium text-zinc-200">Hedef başlığı</span>
        <input
          type="text"
          required
          maxLength={80}
          placeholder="Ör. 3,5 saat ders"
          value={baslik}
          onChange={(o) => setBaslik(o.target.value)}
          className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-emerald-500"
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-zinc-200">Metrik</span>
          <select
            disabled={Boolean(mevcutHedef)}
            value={metrikSecimi}
            onChange={(o) => metrikDegistir(o.target.value)}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 disabled:opacity-60"
          >
            {METRIK_KAYITLARI.map((m) => (
              <option key={m.metrik} value={m.metrik}>
                {m.etiket} ({m.birimEtiketi})
              </option>
            ))}
            <option value="__ozel__">Özel metrik (manuel)…</option>
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-zinc-200">Periyot</span>
          <select
            disabled={Boolean(mevcutHedef)}
            value={periyot}
            onChange={(o) => setPeriyot(o.target.value as Periyot)}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 disabled:opacity-60"
          >
            <option value="gunluk">Günlük</option>
            <option value="haftalik">Haftalık (Pzt-Paz)</option>
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-zinc-200">Yön</span>
          <select
            disabled={Boolean(mevcutHedef)}
            value={yon}
            onChange={(o) => setYon(o.target.value as Yon)}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 disabled:opacity-60"
          >
            <option value="en_az">En az (≥)</option>
            <option value="en_cok">En çok / limit (≤)</option>
          </select>
        </label>
      </div>

      {metrikSecimi === '__ozel__' && (
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-zinc-200">Özel metrik kodu</span>
          <input
            type="text"
            disabled={Boolean(mevcutHedef)}
            placeholder="ornek_metrik"
            value={ozelMetrik}
            onChange={(o) => setOzelMetrik(o.target.value)}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 disabled:opacity-60"
          />
          <span className="text-xs text-amber-300/90">
            Kayıtlı olmayan metrikler yalnızca manuel değer girişiyle değerlendirilir.
          </span>
        </label>
      )}

      {mevcutHedef && (
        <p className="text-xs text-zinc-500">
          Geçmiş halkaların bozulmaması için metrik, periyot ve yön sonradan değiştirilemez. Eşik
          değişikliği bugünden ({bugun}) itibaren yeni sürüm açar.
        </p>
      )}

      {dakikaMi && (
        <div className="flex items-center gap-2 text-xs text-zinc-400">
          <span>Giriş birimi:</span>
          <button
            type="button"
            onClick={() => setGirisBirimi('temel')}
            className={`rounded-md px-2 py-1 ${girisBirimi === 'temel' ? 'bg-zinc-800 text-zinc-100' : 'hover:text-zinc-200'}`}
          >
            Dakika (dk)
          </button>
          <button
            type="button"
            onClick={() => setGirisBirimi('saat')}
            className={`rounded-md px-2 py-1 ${girisBirimi === 'saat' ? 'bg-zinc-800 text-zinc-100' : 'hover:text-zinc-200'}`}
          >
            Saat (ör. 3,5 → 210 dk)
          </button>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-zinc-200">
            Tam eşik ({dakikaMi && girisBirimi === 'saat' ? 'saat' : temelBirim})
          </span>
          <input
            type="text"
            inputMode="decimal"
            required
            value={tamMetin}
            onChange={(o) => setTamMetin(o.target.value)}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 outline-none focus:border-emerald-500"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-zinc-200">
            Bronz eşik (isteğe bağlı, {dakikaMi && girisBirimi === 'saat' ? 'saat' : temelBirim})
          </span>
          <input
            type="text"
            inputMode="decimal"
            placeholder="Yok"
            value={bronzMetin}
            onChange={(o) => setBronzMetin(o.target.value)}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 outline-none focus:border-emerald-500"
          />
        </label>
      </div>

      {yon === 'en_az' && ondalikSayiCoz(tamMetin) === 0 && (
        <p className="text-xs text-amber-300/90">
          Uyarı: &quot;En az 0&quot; hedefi veri girilen her günü otomatik tam sayar.
        </p>
      )}

      {periyot === 'gunluk' && (
        <div className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-zinc-200">Aktif günler</span>
          <div className="flex flex-wrap gap-1.5">
            {GUN_KISALTMALARI.map((g) => {
              const secili = aktifGunler.includes(g.gun)
              return (
                <button
                  key={g.gun}
                  type="button"
                  onClick={() => gunDegistir(g.gun)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    secili
                      ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  {g.ad}
                </button>
              )
            })}
          </div>
        </div>
      )}

      <label className="flex items-center gap-2.5 text-sm text-zinc-200">
        <input
          type="checkbox"
          checked={arkaplandaGoster}
          onChange={(o) => setArkaplandaGoster(o.target.checked)}
          className="size-4 accent-emerald-500"
        />
        Lively masaüstü arkaplanında göster
      </label>

      {mevcutHedef && siraliSurumler.length > 0 && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
          <p className="mb-2 text-xs font-medium text-zinc-400">Eşik geçmişi</p>
          <ul className="flex flex-col gap-1 text-xs text-zinc-300">
            {siraliSurumler.map((s) => (
              <li key={s.gecerliBaslangic} className="flex justify-between font-mono">
                <span>{s.gecerliBaslangic} itibarıyla</span>
                <span>
                  tam: {s.tamEsik} {temelBirim}
                  {s.bronzEsik !== null ? ` · bronz: ${s.bronzEsik}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {hata && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {hata}
        </p>
      )}

      <div className="mt-1 flex justify-end gap-2">
        <button
          type="button"
          onClick={iptal}
          className="rounded-lg border border-zinc-700 px-3.5 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
        >
          İptal
        </button>
        <button
          type="submit"
          disabled={yukleniyor}
          className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
        >
          {yukleniyor ? 'Kaydediliyor…' : mevcutHedef ? 'Güncelle' : 'Hedef ekle'}
        </button>
      </div>
    </form>
  )
}
