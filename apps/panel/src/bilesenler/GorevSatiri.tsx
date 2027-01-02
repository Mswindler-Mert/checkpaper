import {
  gecikmeNedeni,
  type Gorev,
  type GorevAyarlari,
  type GorevTekrari,
  type GunAnahtari,
} from '@checkpaper/core'

import { geciciGorevMi } from '../kancalar/gorevMutasyonlari.ts'
import { GorevAciklamasi } from './GorevAciklamasi.tsx'
import { IsSatiri, Onay } from './IsSatiri.tsx'
import { OdakDugmesi } from './OdakDugmesi.tsx'
import {
  gecikmeMetni,
  haftaPlanMetni,
  kisaGunMetni,
  kompaktSonTarihMetni,
  sonTarihMetni,
  sureMetni,
  zorlukMetni,
} from './gorevMetni.ts'

function DuzenleDugmesi({
  onClick,
  yanda = false,
  kapali = false,
}: {
  onClick: () => void
  yanda?: boolean
  kapali?: boolean
}) {
  return (
    <div className={`flex shrink-0 items-center ${yanda ? '' : 'pl-12 sm:pl-0'}`}>
      <button
        type="button"
        disabled={kapali}
        onClick={onClick}
        className="min-h-10 rounded-lg border border-gece-700 px-3 py-2 text-xs text-gece-200 hover:bg-gece-800 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Düzenle
      </button>
    </div>
  )
}

function TekrarRozeti({ tekrar }: { tekrar: GorevTekrari }) {
  return (
    <span className="rounded bg-gok-500/15 px-1.5 py-0.5 text-xs font-medium text-gok-300">
      {tekrar === 'gunluk' ? 'Her gün' : 'Her hafta'}
    </span>
  )
}

function AyrintiDetayi({ aciklama }: { aciklama: string }) {
  if (aciklama.trim() === '') return null
  return (
    <details className="group min-w-0 pl-2 sm:pl-12">
      <summary className="inline-flex min-h-10 cursor-pointer select-none items-center gap-1.5 text-xs font-medium text-gece-400 hover:text-gece-200">
        <span aria-hidden="true" className="transition-transform group-open:rotate-90">
          ▸
        </span>
        Ayrıntı
      </summary>
      <div className="mt-1.5 min-w-0">
        <GorevAciklamasi aciklama={aciklama} />
      </div>
    </details>
  )
}

/** Bugün ve Plan listelerinin görev satırı; satıra dokununca düzenleme açılır. */
export function GorevSatiri({
  gorev,
  satirGunu,
  bugun,
  ayarlar,
  ayrinti = false,
  odak = false,
  isaretle,
  duzenle,
}: {
  gorev: Gorev
  /** Satırın altında durduğu gün; günsüz listede `null` ve görevin kendi günü yazılır. */
  satirGunu: GunAnahtari | null
  bugun: GunAnahtari
  ayarlar: GorevAyarlari
  /** Açıklama, zorluk ve tekrar da gösterilsin (Plan). */
  ayrinti?: boolean
  /** Dersi yazılı açık görevde Heatmap düğmesi; derssiz görevin adı Heatmap'te yeni ders açardı. */
  odak?: boolean
  isaretle: (gorev: Gorev, yapildi: boolean) => void
  duzenle: (gorev: Gorev) => void
}) {
  const bitti = gorev.yapildiMs !== null
  const gecici = geciciGorevMi(gorev.id)
  const sonTarih =
    gorev.sonTarihMs === null
      ? null
      : satirGunu === null
        ? sonTarihMetni(gorev.sonTarihMs, bugun, ayarlar)
        : kompaktSonTarihMetni(gorev.sonTarihMs, satirGunu, bugun, ayarlar)
  const bilgiler = [
    gecici ? 'kaydediliyor' : null,
    gorev.isAdi.trim(),
    satirGunu === null && gorev.gun !== null ? kisaGunMetni(gorev.gun, bugun) : null,
    satirGunu === null && gorev.hafta !== null ? haftaPlanMetni(gorev.hafta, bugun) : null,
    sonTarih,
    ayrinti && gorev.tekrar ? (gorev.tekrar === 'gunluk' ? 'her gün' : 'her hafta') : null,
    ayrinti && gorev.zorluk ? zorlukMetni(gorev.zorluk).toLowerCase() : null,
  ].filter((b) => b !== null && b !== '')

  return (
    <li>
      <IsSatiri
        onay={
          <Onay
            yanik={bitti}
            etiket={gorev.baslik}
            {...(gecici ? {} : { onClick: () => isaretle(gorev, !bitti) })}
          />
        }
        baslik={gorev.baslik}
        bitti={bitti}
        bilgi={bilgiler.join(' · ')}
        eylem={odak && !bitti && <OdakDugmesi ad={gorev.isAdi} dakika={gorev.tahminiDk} />}
        sag={gorev.tahminiDk === null ? null : sureMetni(gorev.tahminiDk)}
        {...(gecici ? {} : { onClick: () => duzenle(gorev) })}
      />
      {ayrinti && <AyrintiDetayi aciklama={gorev.aciklama} />}
    </li>
  )
}

export function IsKisimSatiri({
  gorev,
  bugun,
  simdi,
  ayarlar,
  isaretiDegistir,
  duzenle,
}: {
  gorev: Gorev
  bugun: GunAnahtari
  simdi: Date
  ayarlar: GorevAyarlari
  isaretiDegistir: (id: string, yapildi: boolean) => void
  duzenle: (gorev: Gorev) => void
}) {
  const bitti = gorev.yapildiMs !== null
  const gecici = geciciGorevMi(gorev.id)
  const neden = gecikmeNedeni(gorev, bugun, simdi)

  return (
    <li className="flex flex-col gap-2 rounded-xl border border-gece-800/90 bg-gece-950/50 p-2.5 sm:p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <Onay
            yanik={bitti}
            etiket={gorev.baslik}
            {...(gecici ? {} : { onClick: () => isaretiDegistir(gorev.id, !bitti) })}
          />

          <div className="flex min-w-0 flex-1 flex-col gap-1 pt-2 sm:pt-0">
            <span
              className={`break-words text-sm font-medium ${
                bitti ? 'text-gece-500 line-through' : 'text-gece-100'
              }`}
            >
              {gorev.baslik}
            </span>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-gece-400">
              {gecici && <span>kaydediliyor</span>}
              {neden && (
                <span className="rounded bg-mercan-500/15 px-1.5 py-0.5 font-medium text-mercan-300">
                  {gecikmeMetni(neden)}
                </span>
              )}
              {gorev.tekrar !== null && <TekrarRozeti tekrar={gorev.tekrar} />}
              {gorev.gun !== null && <span>{kisaGunMetni(gorev.gun, bugun)}</span>}
              {gorev.gun === null && gorev.hafta !== null && (
                <span>{haftaPlanMetni(gorev.hafta, bugun)}</span>
              )}
              {gorev.sonTarihMs !== null && (
                <span>{sonTarihMetni(gorev.sonTarihMs, bugun, ayarlar)}</span>
              )}
            </div>
          </div>
        </div>

        <DuzenleDugmesi kapali={gecici} onClick={() => duzenle(gorev)} />
      </div>

      <AyrintiDetayi aciklama={gorev.aciklama} />
    </li>
  )
}
