import type { Girdi, GunAnahtari, HayatEloGunKaydi } from '@checkpaper/core'
import { useMemo } from 'react'

import {
  analizVerisiniHazirla,
  degisimMetni,
  degisimTonu,
  eloGrafikVerisi,
  eloUnvanEtiketi,
  haftalikHedefSatiri,
  haftalikIvmeEtiketi,
  uykuOzetMetinleri,
  type DegisimTonu,
  type HaftalikKartTonu,
} from './analizMetni.ts'

const DEGISIM_SINIFLARI: Record<DegisimTonu, string> = {
  pozitif: 'text-emerald-400',
  negatif: 'text-rose-400',
  notr: 'text-zinc-400',
}

const KART_SINIFLARI: Record<HaftalikKartTonu, string> = {
  limit_asildi: 'border-rose-500/40 bg-rose-500/10',
  kritik: 'border-amber-500/40 bg-amber-500/10',
  tamamlandi: 'border-zinc-800 bg-zinc-950/50',
  normal: 'border-zinc-800 bg-zinc-950/50',
}

const ROZET_SINIFLARI: Record<Exclude<HaftalikKartTonu, 'normal'>, string> = {
  limit_asildi: 'font-medium text-rose-300',
  kritik: 'font-medium text-amber-300',
  tamamlandi: 'font-medium text-emerald-300',
}

function EloCizgiGrafigi({ seri }: { seri: readonly HayatEloGunKaydi[] }) {
  const grafik = useMemo(() => eloGrafikVerisi(seri), [seri])
  if (!grafik) {
    return (
      <p className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 px-3 py-4 text-center text-xs text-zinc-500">
        ELO eğrisi için en az 2 günlük geçmiş veri gerekiyor.
      </p>
    )
  }

  return (
    <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-2.5">
      <svg
        viewBox={`0 0 ${grafik.genislik} ${grafik.yukseklik}`}
        // Çizgi, altındaki tarih ekseniyle aynı genişliğe yayılsın (varsayılan oran koruma ortada bırakır).
        preserveAspectRatio="none"
        className="block h-20 w-full"
        role="img"
        aria-label={`Son ${grafik.gunSayisi} günlük Hayat ELO grafiği`}
      >
        <polygon points={grafik.alan} fill="rgb(16 185 129 / 0.14)" />
        <polyline
          fill="none"
          stroke="#34d399"
          strokeWidth="2.2"
          vectorEffect="non-scaling-stroke"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={grafik.cizgi}
        />
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-zinc-500">
        <span>{grafik.ilkTarih}</span>
        <span>Son {grafik.gunSayisi} gün</span>
        <span>{grafik.sonTarih}</span>
      </div>
    </div>
  )
}

/** Hayat ELO'su, Haftalık Akıllı Kota Planlayıcı ve Uyku/Korelasyon içgörüleri. */
export function AnalizPanosu({ girdi, bugun }: { girdi: Girdi; bugun: GunAnahtari }) {
  const { elo, plan, korelasyon, uyku } = useMemo(
    () => analizVerisiniHazirla(girdi, bugun),
    [girdi, bugun],
  )
  const haftalikSatirlar = useMemo(() => plan.hedefler.map(haftalikHedefSatiri), [plan.hedefler])
  const uykuMetinleri = useMemo(() => uykuOzetMetinleri(uyku), [uyku])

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
                {eloUnvanEtiketi(elo.unvan)}
              </span>
            </div>
          </div>
          <div className="flex gap-4 text-right text-xs">
            <div>
              <span className="block text-zinc-500">7 gün</span>
              <span
                className={`font-semibold ${DEGISIM_SINIFLARI[degisimTonu(elo.son7GunDegisim)]}`}
              >
                {degisimMetni(elo.son7GunDegisim)}
              </span>
            </div>
            <div>
              <span className="block text-zinc-500">30 gün</span>
              <span
                className={`font-semibold ${DEGISIM_SINIFLARI[degisimTonu(elo.son30GunDegisim)]}`}
              >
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
            {haftalikIvmeEtiketi(plan.seriIvmesi)}
          </span>
        </div>

        {haftalikSatirlar.length === 0 ? (
          <p className="mt-3 text-xs text-zinc-500">Aktif haftalık hedef bulunmuyor.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2.5">
            {haftalikSatirlar.map((satir) => (
              <li
                key={satir.hedefId}
                className={`rounded-xl border p-3 ${KART_SINIFLARI[satir.ton]}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-zinc-100">{satir.baslik}</span>
                  <span className="text-xs text-zinc-400">{satir.ilerlemeMetni}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-zinc-300">
                    {satir.kotaEtiketi} <b className="text-zinc-100">{satir.kotaDegeri}</b>
                    {satir.kotaEkMetni ? ` ${satir.kotaEkMetni}` : null}
                  </span>
                  {satir.rozet && satir.ton !== 'normal' && (
                    <span className={ROZET_SINIFLARI[satir.ton]}>{satir.rozet}</span>
                  )}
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
            <span className="text-sm font-semibold text-zinc-100">{uykuMetinleri.duzenlilik}</span>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-2.5">
            <span className="block text-[11px] text-zinc-500">Ortalama uyku</span>
            <span className="text-sm font-semibold text-zinc-100">
              {uykuMetinleri.ortalamaUyku}
            </span>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-2.5">
            <span className="block text-[11px] text-zinc-500">7g uyku borcu</span>
            <span className="text-sm font-semibold text-zinc-100">{uykuMetinleri.borc}</span>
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
