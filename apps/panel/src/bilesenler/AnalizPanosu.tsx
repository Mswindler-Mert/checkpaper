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
import { tarihMetni } from './gorevMetni.ts'

const DEGISIM_SINIFLARI: Record<DegisimTonu, string> = {
  pozitif: 'text-isik-400',
  negatif: 'text-mercan-400',
  notr: 'text-gece-400',
}

const KART_SINIFLARI: Record<HaftalikKartTonu, string> = {
  limit_asildi: 'border-mercan-500/40 bg-mercan-500/10',
  kritik: 'border-bronz-500/40 bg-bronz-500/10',
  tamamlandi: 'border-gece-800 bg-gece-950/50',
  normal: 'border-gece-800 bg-gece-950/50',
}

const ROZET_SINIFLARI: Record<Exclude<HaftalikKartTonu, 'normal'>, string> = {
  limit_asildi: 'font-medium text-mercan-300',
  kritik: 'font-medium text-bronz-300',
  tamamlandi: 'font-medium text-isik-300',
}

function EloCizgiGrafigi({ seri }: { seri: readonly HayatEloGunKaydi[] }) {
  const grafik = useMemo(() => eloGrafikVerisi(seri), [seri])
  if (!grafik) {
    return (
      <p className="rounded-xl border border-gece-800/80 bg-gece-950/60 px-3 py-4 text-center text-xs text-gece-500">
        ELO eğrisi için en az 2 günlük geçmiş veri gerekiyor.
      </p>
    )
  }

  return (
    <div className="rounded-xl border border-gece-800/80 bg-gece-950/60 p-2.5">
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
          stroke="#ffcf3f"
          strokeWidth="2.2"
          vectorEffect="non-scaling-stroke"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={grafik.cizgi}
        />
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-gece-500">
        <span>{tarihMetni(grafik.ilkTarih)}</span>
        <span>Son {grafik.gunSayisi} gün</span>
        <span>{tarihMetni(grafik.sonTarih)}</span>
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
      <article className="rounded-2xl border border-gece-800 bg-gece-900 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium tracking-wider text-gece-400 uppercase">
              Hayat ELO&apos;su
            </p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="text-3xl font-semibold tracking-tight text-gece-100">
                {elo.guncelElo}
              </span>
              <span className="rounded-full border border-isik-500/30 bg-isik-500/10 px-2.5 py-0.5 text-xs font-medium text-isik-300">
                {eloUnvanEtiketi(elo.unvan)}
              </span>
            </div>
          </div>
          <div className="flex gap-4 text-right text-xs">
            <div>
              <span className="block text-gece-500">7 gün</span>
              <span
                className={`font-semibold ${DEGISIM_SINIFLARI[degisimTonu(elo.son7GunDegisim)]}`}
              >
                {degisimMetni(elo.son7GunDegisim)}
              </span>
            </div>
            <div>
              <span className="block text-gece-500">30 gün</span>
              <span
                className={`font-semibold ${DEGISIM_SINIFLARI[degisimTonu(elo.son30GunDegisim)]}`}
              >
                {degisimMetni(elo.son30GunDegisim)}
              </span>
            </div>
            <div>
              <span className="block text-gece-500">Zirve</span>
              <span className="font-semibold text-gece-200">{elo.zirveElo}</span>
            </div>
          </div>
        </div>
        <div className="mt-3">
          <EloCizgiGrafigi seri={elo.zamanSerisi} />
        </div>
      </article>

      {/* Haftalık Hedef Akıllı Kota Planlayıcı */}
      <article className="rounded-2xl border border-gece-800 bg-gece-900 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-medium text-gece-200">Haftalık Akıllı Kota Planlayıcı</h3>
            <p className="text-xs text-gece-500">
              Bugün dahil {plan.kalanGunSayisi} gün kaldı · Hafta serisi {plan.haftaZinciri.uzunluk}
            </p>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
              plan.seriIvmesi === 'riskte'
                ? 'border border-bronz-500/40 bg-bronz-500/10 text-bronz-300'
                : 'border border-gece-700 bg-gece-800 text-gece-300'
            }`}
          >
            {haftalikIvmeEtiketi(plan.seriIvmesi)}
          </span>
        </div>

        {haftalikSatirlar.length === 0 ? (
          <p className="mt-3 text-xs text-gece-500">Aktif haftalık hedef bulunmuyor.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2.5">
            {haftalikSatirlar.map((satir) => (
              <li
                key={satir.hedefId}
                className={`rounded-xl border p-3 ${KART_SINIFLARI[satir.ton]}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-gece-100">{satir.baslik}</span>
                  <span className="text-xs text-gece-400">{satir.ilerlemeMetni}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-gece-300">
                    {satir.kotaEtiketi} <b className="text-gece-100">{satir.kotaDegeri}</b>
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
      <article className="rounded-2xl border border-gece-800 bg-gece-900 p-4">
        <h3 className="text-sm font-medium text-gece-200">
          Uyku Düzenliliği &amp; Davranış İçgörüleri
        </h3>
        <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-gece-800 bg-gece-950/50 p-2.5">
            <span className="block text-[11px] text-gece-500">Düzenlilik</span>
            <span className="text-sm font-semibold text-gece-100">{uykuMetinleri.duzenlilik}</span>
          </div>
          <div className="rounded-xl border border-gece-800 bg-gece-950/50 p-2.5">
            <span className="block text-[11px] text-gece-500">Ortalama uyku</span>
            <span className="text-sm font-semibold text-gece-100">
              {uykuMetinleri.ortalamaUyku}
            </span>
          </div>
          <div className="rounded-xl border border-gece-800 bg-gece-950/50 p-2.5">
            <span className="block text-[11px] text-gece-500">7g uyku borcu</span>
            <span className="text-sm font-semibold text-gece-100">{uykuMetinleri.borc}</span>
          </div>
        </div>

        {korelasyon.anlamliBulgular.length === 0 ? (
          <p className="mt-3 text-xs text-gece-500">
            Anlamlı korelasyon içgörüsü için en az {korelasyon.minGun} günlük eşleşen uyku, adım ve
            oturum verisi biriktiğinde bulgular burada görünür.
          </p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {korelasyon.anlamliBulgular.map((bulgu) => (
              <li
                key={bulgu.anahtar}
                className="rounded-xl border border-gece-800 bg-gece-950/50 px-3 py-2 text-xs text-gece-300"
              >
                <p>{bulgu.aciklama}</p>
                <span className="mt-0.5 block text-[11px] text-gece-500">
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
