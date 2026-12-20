import {
  dizinOlustur,
  haftalikPlanHesapla,
  hayatEloHesapla,
  korelasyonAnaliziHesapla,
  uykuDuzenliligiHesapla,
  type Girdi,
  type GunAnahtari,
  type HaftalikSeriIvmesi,
  type HayatEloGunKaydi,
  type HayatEloUnvani,
} from '@checkpaper/core'
import { useMemo } from 'react'

const UNVAN_ETIKETLERI: Record<HayatEloUnvani, string> = {
  Baslangic: 'Başlangıç',
  Duzenli: 'Düzenli',
  Odakli: 'Odaklı',
  Usta: 'Usta',
  Efsane: 'Efsane',
}

const IVME_ETIKETLERI: Record<HaftalikSeriIvmesi, string> = {
  yukseliste: 'Yükselişte',
  korunuyor: 'Seri korunuyor',
  riskte: 'Kritik eşik',
  baslangic: 'Yeni seri',
  notr: 'Haftalık hedef yok',
}

function degisimMetni(deger: number): string {
  if (deger > 0) return `+${deger}`
  return String(deger)
}

function degisimSinifi(deger: number): string {
  if (deger > 0) return 'text-emerald-400'
  if (deger < 0) return 'text-rose-400'
  return 'text-zinc-400'
}

function EloCizgiGrafigi({ seri }: { seri: readonly HayatEloGunKaydi[] }) {
  const sonNoktalar = seri.slice(-30)
  if (sonNoktalar.length < 2) {
    return (
      <p className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 px-3 py-4 text-center text-xs text-zinc-500">
        ELO eğrisi için en az 2 günlük geçmiş veri gerekiyor.
      </p>
    )
  }

  const genislik = 320
  const yukseklik = 84
  const dolgu = 8
  const elolar = sonNoktalar.map((k) => k.elo)
  const minElo = Math.min(...elolar) - 10
  const maxElo = Math.max(...elolar) + 10
  const aralik = Math.max(1, maxElo - minElo)

  const noktalar = sonNoktalar.map((kayit, indeks) => {
    const x = dolgu + (indeks / Math.max(1, sonNoktalar.length - 1)) * (genislik - dolgu * 2)
    const y = yukseklik - dolgu - ((kayit.elo - minElo) / aralik) * (yukseklik - dolgu * 2)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })

  const cizgi = noktalar.join(' ')
  const ilkX = dolgu.toFixed(1)
  const sonX = (genislik - dolgu).toFixed(1)
  const tabanY = (yukseklik - dolgu).toFixed(1)
  const alan = `${ilkX},${tabanY} ${cizgi} ${sonX},${tabanY}`

  return (
    <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-2.5">
      <svg
        viewBox={`0 0 ${genislik} ${yukseklik}`}
        className="block h-20 w-full"
        role="img"
        aria-label="Son 30 günlük Hayat ELO grafiği"
      >
        <polygon points={alan} fill="rgb(16 185 129 / 0.14)" />
        <polyline
          fill="none"
          stroke="#34d399"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={cizgi}
        />
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-zinc-500">
        <span>{sonNoktalar[0]?.tarih}</span>
        <span>Son {sonNoktalar.length} gün</span>
        <span>{sonNoktalar.at(-1)?.tarih}</span>
      </div>
    </div>
  )
}

/** Hayat ELO'su, Haftalık Akıllı Kota Planlayıcı ve Uyku/Korelasyon içgörüleri. */
export function AnalizPanosu({ girdi, bugun }: { girdi: Girdi; bugun: GunAnahtari }) {
  const analiz = useMemo(() => {
    const dizin = dizinOlustur(girdi)
    return {
      elo: hayatEloHesapla(dizin, bugun),
      plan: haftalikPlanHesapla(dizin, bugun),
      korelasyon: korelasyonAnaliziHesapla(dizin),
      uyku: uykuDuzenliligiHesapla([], {
        bugun,
        saatDilimi: girdi.ayarlar.saatDilimi,
        gunlukMetrikler: girdi.metrikler,
      }),
    }
  }, [girdi, bugun])

  const { elo, plan, korelasyon, uyku } = analiz

  return (
    <div className="flex flex-col gap-4">
      {/* Hayat ELO'su Kartı */}
      <article className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium tracking-wider text-zinc-400 uppercase">
              Hayat ELO&apos;su
            </p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="text-3xl font-semibold tracking-tight text-zinc-100">
                {elo.guncelElo}
              </span>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                {UNVAN_ETIKETLERI[elo.unvan]}
              </span>
            </div>
          </div>
          <div className="flex gap-4 text-right text-xs">
            <div>
              <span className="block text-zinc-500">7 gün</span>
              <span className={`font-semibold ${degisimSinifi(elo.son7GunDegisim)}`}>
                {degisimMetni(elo.son7GunDegisim)}
              </span>
            </div>
            <div>
              <span className="block text-zinc-500">30 gün</span>
              <span className={`font-semibold ${degisimSinifi(elo.son30GunDegisim)}`}>
                {degisimMetni(elo.son30GunDegisim)}
              </span>
            </div>
            <div>
              <span className="block text-zinc-500">Zirve</span>
              <span className="font-semibold text-zinc-200">{elo.zirveElo}</span>
            </div>
          </div>
        </div>
        <div className="mt-3">
          <EloCizgiGrafigi seri={elo.zamanSerisi} />
        </div>
      </article>

      {/* Haftalık Hedef Akıllı Kota Planlayıcı */}
      <article className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-medium text-zinc-200">Haftalık Akıllı Kota Planlayıcı</h3>
            <p className="text-xs text-zinc-500">
              Bugün dahil {plan.kalanGunSayisi} gün kaldı · Hafta serisi {plan.haftaZinciri.uzunluk}
            </p>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
              plan.seriIvmesi === 'riskte'
                ? 'border border-amber-500/40 bg-amber-500/10 text-amber-300'
                : 'border border-zinc-700 bg-zinc-800 text-zinc-300'
            }`}
          >
            {IVME_ETIKETLERI[plan.seriIvmesi]}
          </span>
        </div>

        {plan.hedefler.length === 0 ? (
          <p className="mt-3 text-xs text-zinc-500">Aktif haftalık hedef bulunmuyor.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2.5">
            {plan.hedefler.map((h) => (
              <li
                key={h.hedefId}
                className={`rounded-xl border p-3 ${
                  h.durum === 'limit_asildi'
                    ? 'border-rose-500/40 bg-rose-500/10'
                    : h.kritikGun
                      ? 'border-amber-500/40 bg-amber-500/10'
                      : 'border-zinc-800 bg-zinc-950/50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-zinc-100">{h.baslik}</span>
                  <span className="text-xs text-zinc-400">
                    {Math.round(h.mevcutDeger)} / {h.tamEsik} {h.birim}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  {h.yon === 'en_az' ? (
                    <span className="text-zinc-300">
                      Bugün önerilen kota:{' '}
                      <b className="text-zinc-100">
                        {h.bugunOnerilenKota} {h.birim}
                      </b>
                      {h.bugunkuKatki > 0 && ` (bugün kalan: ${h.bugunKalanKota} ${h.birim})`}
                    </span>
                  ) : (
                    <span className="text-zinc-300">
                      Günlük güvenli tavan:{' '}
                      <b className="text-zinc-100">
                        {h.gunlukTavanButce ?? 0} {h.birim}
                      </b>{' '}
                      · Kalan bütçe: {h.kalanGuvenliButce ?? 0} {h.birim}
                    </span>
                  )}
                  {h.durum === 'limit_asildi' ? (
                    <span className="font-medium text-rose-300">Haftalık limit aşıldı</span>
                  ) : h.kritikGun ? (
                    <span className="font-medium text-amber-300">Kritik gün</span>
                  ) : h.durum === 'tamamlandi' ? (
                    <span className="font-medium text-emerald-300">Tamamlandı</span>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </article>

      {/* Korelasyon & Uyku Düzenliliği İçgörüleri */}
      <article className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
        <h3 className="text-sm font-medium text-zinc-200">
          Uyku Düzenliliği &amp; Davranış İçgörüleri
        </h3>
        <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-2.5">
            <span className="block text-[11px] text-zinc-500">Düzenlilik</span>
            <span className="text-sm font-semibold text-zinc-100">
              {uyku.veriGunSayisi >= 2 ? `${uyku.duzenlilikPuani}/100` : '—'}
            </span>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-2.5">
            <span className="block text-[11px] text-zinc-500">Ortalama uyku</span>
            <span className="text-sm font-semibold text-zinc-100">
              {uyku.ortalamaUykuDk !== null ? `${uyku.ortalamaUykuDk} dk` : '—'}
            </span>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-2.5">
            <span className="block text-[11px] text-zinc-500">7g uyku borcu</span>
            <span className="text-sm font-semibold text-zinc-100">{uyku.son7GunBorcDk} dk</span>
          </div>
        </div>

        {korelasyon.anlamliBulgular.length === 0 ? (
          <p className="mt-3 text-xs text-zinc-500">
            Anlamlı korelasyon içgörüsü için en az {korelasyon.minGun} günlük eşleşen uyku, adım ve
            oturum verisi biriktiğinde bulgular burada görünür.
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {korelasyon.anlamliBulgular.map((bulgu) => (
              <li
                key={bulgu.anahtar}
                className="rounded-xl border border-zinc-800 bg-zinc-950/50 px-3 py-2 text-xs text-zinc-300"
              >
                <p>{bulgu.aciklama}</p>
                <span className="mt-0.5 block text-[11px] text-zinc-500">
                  r = {bulgu.pearsonR} · {bulgu.orneklemSayisi} gün örneklem
                </span>
              </li>
            ))}
          </ul>
        )}
      </article>
    </div>
  )
}
