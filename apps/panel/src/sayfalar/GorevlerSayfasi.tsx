import {
  gecerliGunMu,
  gorevleriGrupla,
  gunAnahtariYap,
  gunEkle,
  haftaBaslangici,
  haftaGorunumu,
  isAnahtari,
  isIlerlemeleri,
  islereGoreGrupla,
  kalanDakika,
  type Ayarlar,
  type Gorev,
  type GorevBolumu,
  type GorevGirdisi,
  type GunAnahtari,
  type IsGrubu,
  type IsIlerlemesi,
} from '@checkpaper/core'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useRef, useState, type FormEvent } from 'react'

import { GorevSatiri, IsKisimSatiri, KompaktHaftaSatiri } from '../bilesenler/GorevSatiri.tsx'
import { HataKutusu } from '../bilesenler/HataKutusu.tsx'
import { Modal } from '../bilesenler/Modal.tsx'
import { haftaGunuBasligi, sureMetni } from '../bilesenler/gorevMetni.ts'
import { gorevleriGetir, SORGU_ANAHTARLARI } from '../db/sorgular.ts'
import { useGorevMutasyonlari } from '../kancalar/useGorevMutasyonlari.ts'
import { GorevFormu } from './GorevFormu.tsx'

type HizliPlan = 'bugun' | 'hafta' | 'gun'

export function GorevlerSayfasi({
  bugun,
  simdi,
  ayarlar,
}: {
  bugun: GunAnahtari
  simdi: Date
  ayarlar: Ayarlar
}) {
  const gorevlerSorgu = useQuery({
    queryKey: SORGU_ANAHTARLARI.gorevler,
    queryFn: gorevleriGetir,
  })
  const { olustur, guncelle, yapildiIsaretle, sil } = useGorevMutasyonlari()

  // `isPending` ekrana bir çizim sonra yansır; aynı anda gelen ikinci gönderimi bu kilit durdurur.
  const ekleniyor = useRef(false)
  const hizliBaslikRef = useRef<HTMLInputElement>(null)
  const [hizliBaslik, setHizliBaslik] = useState('')
  const [hizliPlan, setHizliPlan] = useState<HizliPlan>('bugun')
  const [hizliGun, setHizliGun] = useState<string>(() => gunEkle(bugun, 1))

  const [yeniFormAcik, setYeniFormAcik] = useState(false)
  const [formBaslangicIsAdi, setFormBaslangicIsAdi] = useState('')
  const [formSayaci, setFormSayaci] = useState(0)
  const [duzenlenen, setDuzenlenen] = useState<Gorev | null>(null)
  const [silinecek, setSilinecek] = useState<Gorev | null>(null)

  const gorevler = useMemo(() => gorevlerSorgu.data ?? [], [gorevlerSorgu.data])

  const gruplar = useMemo(
    () => gorevleriGrupla(gorevler, bugun, simdi, ayarlar),
    [gorevler, bugun, simdi, ayarlar],
  )

  const hafta = useMemo(
    () => haftaGorunumu(gorevler, bugun, simdi, ayarlar),
    [gorevler, bugun, simdi, ayarlar],
  )

  const haftaTumGorevler = useMemo(
    () => [...hafta.gunler.flatMap((g) => g.gorevler), ...hafta.gunsuz],
    [hafta],
  )

  const isGruplari = useMemo(() => islereGoreGrupla(gorevler, ayarlar), [gorevler, ayarlar])
  const aktifIsler = useMemo(
    () => isGruplari.filter((grup) => grup.biten < grup.toplam),
    [isGruplari],
  )
  const bitmisIsler = useMemo(
    () => isGruplari.filter((grup) => grup.biten === grup.toplam),
    [isGruplari],
  )

  const sonraGorevler = useMemo(
    () => gruplar.sonra.filter((g) => isAnahtari(g.isAdi) === ''),
    [gruplar.sonra],
  )
  const bitenIssizGorevler = useMemo(
    () => gruplar.biten.filter((g) => isAnahtari(g.isAdi) === ''),
    [gruplar.biten],
  )
  const bitenTumGorevler = useMemo(
    () => [...bitenIssizGorevler, ...bitmisIsler.flatMap((g) => g.gorevler)],
    [bitenIssizGorevler, bitmisIsler],
  )

  const ilerlemeler = useMemo(() => isIlerlemeleri(gorevler), [gorevler])

  const mevcutIsAdlari = useMemo(() => {
    const gorulen = new Map<string, string>()
    for (const g of gorevler) {
      const anahtar = isAnahtari(g.isAdi)
      if (anahtar !== '' && !gorulen.has(anahtar)) {
        gorulen.set(anahtar, g.isAdi.trim())
      }
    }
    return [...gorulen.values()]
  }, [gorevler])

  /** Seçili düğmenin karşılığı; "Bir gün" seçili ama tarih geçersizse `null`. */
  function hizliPlaniCoz(): Pick<GorevGirdisi, 'gun' | 'hafta'> | null {
    if (hizliPlan === 'bugun') return { gun: bugun, hafta: null }
    if (hizliPlan === 'hafta') return { gun: null, hafta: haftaBaslangici(bugun) }
    return gecerliGunMu(hizliGun) ? { gun: gunAnahtariYap(hizliGun), hafta: null } : null
  }

  function gorevEkle(girdi: GorevGirdisi, basarili: () => void) {
    if (ekleniyor.current) return
    ekleniyor.current = true
    olustur.mutate(girdi, {
      onSuccess: basarili,
      onSettled: () => {
        ekleniyor.current = false
      },
    })
  }

  function hizliEkleGonder(olay: FormEvent<HTMLFormElement>) {
    olay.preventDefault()
    const temizBaslik = hizliBaslik.trim()
    if (!temizBaslik) return

    const plan = hizliPlaniCoz()
    if (!plan) return

    gorevEkle(
      {
        baslik: temizBaslik,
        isAdi: '',
        aciklama: '',
        ...plan,
        sonTarihMs: null,
        tahminiDk: null,
        zorluk: null,
        tekrar: null,
      },
      () => {
        setHizliBaslik('')
        hizliBaslikRef.current?.focus()
      },
    )
  }

  function ayrintiliAc() {
    olustur.reset()
    setFormBaslangicIsAdi('')
    setFormSayaci((s) => s + 1)
    setYeniFormAcik(true)
  }

  function kisimEkleAc(isAdi: string) {
    olustur.reset()
    setFormBaslangicIsAdi(isAdi)
    setFormSayaci((s) => s + 1)
    setYeniFormAcik(true)
  }

  function duzenlemeyiAc(gorev: Gorev) {
    guncelle.reset()
    setDuzenlenen(gorev)
  }

  function formdanOlustur(girdi: GorevGirdisi) {
    gorevEkle(girdi, () => {
      setYeniFormAcik(false)
      setHizliBaslik('')
    })
  }

  function formdanGuncelle(girdi: GorevGirdisi) {
    if (!duzenlenen) return
    guncelle.mutate(
      { id: duzenlenen.id, girdi },
      {
        onSuccess: () => setDuzenlenen(null),
      },
    )
  }

  function isaretiDegistir(id: string, yapildi: boolean) {
    yapildiIsaretle.mutate({ id, yapildi })
  }

  function silmeyiOnayla() {
    if (!silinecek) return
    const id = silinecek.id
    setSilinecek(null)
    sil.mutate(id)
  }

  if (gorevlerSorgu.isPending) {
    return <p className="text-sm text-zinc-400">Görevler yükleniyor…</p>
  }

  if (gorevlerSorgu.error) {
    return <HataKutusu hata={gorevlerSorgu.error} tekrarDene={() => void gorevlerSorgu.refetch()} />
  }

  const hizliEkleHatasi = !yeniFormAcik ? olustur.error : null
  const sayfaMutasyonHatasi = yapildiIsaretle.error ?? sil.error ?? hizliEkleHatasi

  return (
    <section className="flex flex-col gap-5">
      <form
        onSubmit={hizliEkleGonder}
        className="flex flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3.5 sm:p-4"
      >
        <input
          ref={hizliBaslikRef}
          type="text"
          maxLength={120}
          placeholder="Ne yapacaksın?"
          aria-label="Yeni görev başlığı"
          value={hizliBaslik}
          onChange={(o) => setHizliBaslik(o.target.value)}
          className="min-h-10 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-emerald-500"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { deger: 'bugun', etiket: 'Bugün' },
                { deger: 'hafta', etiket: 'Bu hafta' },
                { deger: 'gun', etiket: 'Bir gün' },
              ] as const
            ).map((secenek) => {
              const secili = hizliPlan === secenek.deger
              return (
                <button
                  key={secenek.deger}
                  type="button"
                  onClick={() => setHizliPlan(secenek.deger)}
                  className={`min-h-10 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                    secili
                      ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  {secenek.etiket}
                </button>
              )
            })}

            {hizliPlan === 'gun' && (
              <input
                type="date"
                required
                min={bugun}
                aria-label="Görev tarihi"
                value={hizliGun}
                onChange={(o) => setHizliGun(o.target.value)}
                className="scheme-dark min-h-10 rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-emerald-500"
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={ayrintiliAc}
              className="min-h-10 rounded-lg border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              Ayrıntılı ekle
            </button>
            <button
              type="submit"
              disabled={olustur.isPending || hizliBaslik.trim() === ''}
              className="min-h-10 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {olustur.isPending ? 'Ekleniyor…' : 'Ekle'}
            </button>
          </div>
        </div>
      </form>

      <HataKutusu hata={sayfaMutasyonHatasi} />

      {gruplar.geciken.length > 0 && (
        <GorevBolumKutusu
          baslik="Gecikenler"
          bolum="geciken"
          gorevler={gruplar.geciken}
          bugun={bugun}
          simdi={simdi}
          saatDilimi={ayarlar.saatDilimi}
          ilerlemeler={ilerlemeler}
          gecikenVurgulu
          isaretiDegistir={isaretiDegistir}
          duzenle={duzenlemeyiAc}
        />
      )}

      <GorevBolumKutusu
        baslik="Bugün"
        bolum="bugun"
        gorevler={gruplar.bugun}
        bosMetni="Bugün için görev yok."
        bugun={bugun}
        simdi={simdi}
        saatDilimi={ayarlar.saatDilimi}
        ilerlemeler={ilerlemeler}
        isaretiDegistir={isaretiDegistir}
        duzenle={duzenlemeyiAc}
      />

      <div className="flex flex-col gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/30 p-3.5 sm:p-4">
        <h2 className="text-sm font-semibold">
          <BolumBaslikIcerigi baslik="Bu hafta" gorevler={haftaTumGorevler} />
        </h2>

        {haftaTumGorevler.length === 0 ? (
          <p className="text-sm text-zinc-500">Bu hafta için görev yok.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {hafta.gunler.map((gunGrubu) => (
              <div key={gunGrubu.gun} className="flex flex-col gap-1.5">
                <h3
                  className={`text-xs font-medium ${
                    gunGrubu.gun === bugun ? 'text-emerald-300' : 'text-zinc-400'
                  }`}
                >
                  {haftaGunuBasligi(gunGrubu.gun, bugun)}
                </h3>
                <ul className="flex flex-col gap-1.5">
                  {gunGrubu.gorevler.map((gorev) => (
                    <KompaktHaftaSatiri
                      key={`hafta-${gunGrubu.gun}-${gorev.id}`}
                      gorev={gorev}
                      satirGunu={gunGrubu.gun}
                      bugun={bugun}
                      simdi={simdi}
                      saatDilimi={ayarlar.saatDilimi}
                      isaretiDegistir={isaretiDegistir}
                      duzenle={duzenlemeyiAc}
                    />
                  ))}
                </ul>
              </div>
            ))}

            {hafta.gunsuz.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <h3 className="text-xs font-medium text-zinc-400">Günü belli değil</h3>
                <GorevListesi
                  bolum="hafta"
                  gorevler={hafta.gunsuz}
                  bugun={bugun}
                  simdi={simdi}
                  saatDilimi={ayarlar.saatDilimi}
                  ilerlemeler={ilerlemeler}
                  isaretiDegistir={isaretiDegistir}
                  duzenle={duzenlemeyiAc}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {aktifIsler.length > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/30 p-3.5 sm:p-4">
          <h2 className="text-sm font-semibold text-zinc-200">İşler</h2>
          <div className="flex flex-col gap-3">
            {aktifIsler.map((grup) => (
              <IsGrubuKutusu
                key={grup.anahtar}
                grup={grup}
                bugun={bugun}
                simdi={simdi}
                saatDilimi={ayarlar.saatDilimi}
                isaretiDegistir={isaretiDegistir}
                duzenle={duzenlemeyiAc}
                kisimEkle={kisimEkleAc}
              />
            ))}
          </div>
        </div>
      )}

      {sonraGorevler.length > 0 && (
        <GorevBolumKutusu
          baslik="Sonra"
          bolum="sonra"
          gorevler={sonraGorevler}
          bugun={bugun}
          simdi={simdi}
          saatDilimi={ayarlar.saatDilimi}
          ilerlemeler={ilerlemeler}
          isaretiDegistir={isaretiDegistir}
          duzenle={duzenlemeyiAc}
        />
      )}

      {bitenTumGorevler.length > 0 && (
        <details className="rounded-2xl border border-zinc-800/80 bg-zinc-900/30 p-3.5 sm:p-4">
          <summary className="cursor-pointer select-none text-sm font-medium text-zinc-400">
            <BolumBaslikIcerigi baslik="Bitenler" gorevler={bitenTumGorevler} />
          </summary>
          <div className="mt-3 flex flex-col gap-3">
            {bitmisIsler.map((grup) => (
              <IsGrubuKutusu
                key={`biten-is-${grup.anahtar}`}
                grup={grup}
                bugun={bugun}
                simdi={simdi}
                saatDilimi={ayarlar.saatDilimi}
                isaretiDegistir={isaretiDegistir}
                duzenle={duzenlemeyiAc}
                kisimEkle={kisimEkleAc}
              />
            ))}
            {bitenIssizGorevler.length > 0 && (
              <GorevListesi
                bolum="biten"
                gorevler={bitenIssizGorevler}
                bugun={bugun}
                simdi={simdi}
                saatDilimi={ayarlar.saatDilimi}
                ilerlemeler={ilerlemeler}
                isaretiDegistir={isaretiDegistir}
                duzenle={duzenlemeyiAc}
              />
            )}
          </div>
        </details>
      )}

      <Modal acik={yeniFormAcik} baslik="Yeni görev ekle" kapat={() => setYeniFormAcik(false)}>
        <GorevFormu
          key={`yeni-${formSayaci}`}
          baslangicBaslik={hizliBaslik.trim()}
          baslangicIsAdi={formBaslangicIsAdi}
          baslangicPlani={hizliPlaniCoz()}
          mevcutIsAdlari={mevcutIsAdlari}
          bugun={bugun}
          saatDilimi={ayarlar.saatDilimi}
          yukleniyor={olustur.isPending}
          hata={olustur.error}
          kaydet={formdanOlustur}
          iptal={() => setYeniFormAcik(false)}
        />
      </Modal>

      <Modal acik={duzenlenen !== null} baslik="Görevi düzenle" kapat={() => setDuzenlenen(null)}>
        {duzenlenen && (
          <GorevFormu
            key={duzenlenen.id}
            mevcutGorev={duzenlenen}
            mevcutIsAdlari={mevcutIsAdlari}
            bugun={bugun}
            saatDilimi={ayarlar.saatDilimi}
            yukleniyor={guncelle.isPending}
            hata={guncelle.error}
            kaydet={formdanGuncelle}
            iptal={() => setDuzenlenen(null)}
            silIstegi={() => {
              const hedef = duzenlenen
              setDuzenlenen(null)
              setSilinecek(hedef)
            }}
          />
        )}
      </Modal>

      <Modal acik={silinecek !== null} baslik="Görevi sil" kapat={() => setSilinecek(null)}>
        {silinecek && (
          <div className="flex flex-col gap-4 text-sm text-zinc-300">
            <p className="break-words">
              <strong>{silinecek.baslik}</strong> görevini silmek istiyor musun?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSilinecek(null)}
                className="min-h-10 rounded-lg border border-zinc-700 px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={silmeyiOnayla}
                className="min-h-10 rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-red-400"
              >
                Sil
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  )
}

function BolumBaslikIcerigi({
  baslik,
  gorevler,
  vurgulu = false,
}: {
  baslik: string
  gorevler: readonly Gorev[]
  vurgulu?: boolean
}) {
  const biten = gorevler.filter((g) => g.yapildiMs !== null).length
  const kalan = kalanDakika(gorevler)
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span className={vurgulu ? 'text-red-300' : 'text-zinc-200'}>{baslik}</span>
      <span className="font-mono text-xs text-zinc-400">
        {biten}/{gorevler.length}
      </span>
      {kalan > 0 && <span className="text-xs text-zinc-400">· yaklaşık {sureMetni(kalan)}</span>}
    </span>
  )
}

function GorevBolumKutusu({
  baslik,
  bolum,
  gorevler,
  bosMetni,
  bugun,
  simdi,
  saatDilimi,
  ilerlemeler,
  gecikenVurgulu = false,
  isaretiDegistir,
  duzenle,
}: {
  baslik: string
  bolum: GorevBolumu
  gorevler: readonly Gorev[]
  bosMetni?: string
  bugun: GunAnahtari
  simdi: Date
  saatDilimi: string
  ilerlemeler: ReadonlyMap<string, IsIlerlemesi>
  gecikenVurgulu?: boolean
  isaretiDegistir: (id: string, yapildi: boolean) => void
  duzenle: (gorev: Gorev) => void
}) {
  return (
    <div
      className={`flex flex-col gap-2.5 rounded-2xl border p-3.5 sm:p-4 ${
        gecikenVurgulu ? 'border-red-500/30 bg-red-950/20' : 'border-zinc-800/80 bg-zinc-900/30'
      }`}
    >
      <h2 className="text-sm font-semibold">
        <BolumBaslikIcerigi baslik={baslik} gorevler={gorevler} vurgulu={gecikenVurgulu} />
      </h2>

      {gorevler.length === 0 ? (
        bosMetni ? (
          <p className="text-sm text-zinc-500">{bosMetni}</p>
        ) : null
      ) : (
        <GorevListesi
          bolum={bolum}
          gorevler={gorevler}
          bugun={bugun}
          simdi={simdi}
          saatDilimi={saatDilimi}
          ilerlemeler={ilerlemeler}
          isaretiDegistir={isaretiDegistir}
          duzenle={duzenle}
        />
      )}
    </div>
  )
}

function GorevListesi({
  bolum,
  gorevler,
  bugun,
  simdi,
  saatDilimi,
  ilerlemeler,
  isaretiDegistir,
  duzenle,
}: {
  bolum: GorevBolumu
  gorevler: readonly Gorev[]
  bugun: GunAnahtari
  simdi: Date
  saatDilimi: string
  ilerlemeler: ReadonlyMap<string, IsIlerlemesi>
  isaretiDegistir: (id: string, yapildi: boolean) => void
  duzenle: (gorev: Gorev) => void
}) {
  return (
    <ul className="flex flex-col gap-2">
      {gorevler.map((gorev) => (
        <GorevSatiri
          key={`${bolum}-${gorev.id}`}
          bolum={bolum}
          gorev={gorev}
          bugun={bugun}
          simdi={simdi}
          saatDilimi={saatDilimi}
          ilerlemeler={ilerlemeler}
          isaretiDegistir={isaretiDegistir}
          duzenle={duzenle}
        />
      ))}
    </ul>
  )
}

function IsGrubuKutusu({
  grup,
  bugun,
  simdi,
  saatDilimi,
  isaretiDegistir,
  duzenle,
  kisimEkle,
}: {
  grup: IsGrubu
  bugun: GunAnahtari
  simdi: Date
  saatDilimi: string
  isaretiDegistir: (id: string, yapildi: boolean) => void
  duzenle: (gorev: Gorev) => void
  kisimEkle: (isAdi: string) => void
}) {
  const kalan = kalanDakika(grup.gorevler)
  const yuzde = grup.toplam > 0 ? Math.round((grup.biten / grup.toplam) * 100) : 0

  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 sm:p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h3 className="break-words text-sm font-semibold text-zinc-100">{grup.ad}</h3>
          <span className="font-mono text-xs text-zinc-400">
            {grup.biten}/{grup.toplam}
          </span>
          {kalan > 0 && (
            <span className="text-xs text-zinc-400">· yaklaşık {sureMetni(kalan)}</span>
          )}
        </div>

        <button
          type="button"
          onClick={() => kisimEkle(grup.ad)}
          className="min-h-10 shrink-0 rounded-lg border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
        >
          + Kısım ekle
        </button>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
        <div
          className="h-full rounded-full bg-emerald-500 transition-all"
          style={{ width: `${yuzde}%` }}
        />
      </div>

      <ul className="flex flex-col gap-2">
        {grup.gorevler.map((gorev) => (
          <IsKisimSatiri
            key={`is-${grup.anahtar}-${gorev.id}`}
            gorev={gorev}
            bugun={bugun}
            simdi={simdi}
            saatDilimi={saatDilimi}
            isaretiDegistir={isaretiDegistir}
            duzenle={duzenle}
          />
        ))}
      </ul>
    </div>
  )
}
