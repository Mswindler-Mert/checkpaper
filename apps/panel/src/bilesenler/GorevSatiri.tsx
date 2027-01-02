import {
  gecikmeNedeni,
  isAnahtari,
  type Gorev,
  type GorevBolumu,
  type GorevTekrari,
  type GunAnahtari,
  type IsIlerlemesi,
} from '@checkpaper/core'

import { GorevAciklamasi } from './GorevAciklamasi.tsx'
import {
  gecikmeMetni,
  haftaPlanMetni,
  kisaGunMetni,
  kompaktSonTarihMetni,
  sonTarihMetni,
  sureMetni,
  tarihMetni,
  zorlukMetni,
} from './gorevMetni.ts'

function GorevOnayKutusu({
  baslik,
  bitti,
  degistir,
}: {
  baslik: string
  bitti: boolean
  degistir: (yapildi: boolean) => void
}) {
  return (
    <label className="flex min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg hover:bg-zinc-800/60">
      <input
        type="checkbox"
        aria-label={baslik}
        checked={bitti}
        onChange={(o) => degistir(o.target.checked)}
        className="size-4 accent-emerald-500"
      />
    </label>
  )
}

function DuzenleDugmesi({ onClick, yanda = false }: { onClick: () => void; yanda?: boolean }) {
  return (
    <div className={`flex shrink-0 items-center ${yanda ? '' : 'pl-12 sm:pl-0'}`}>
      <button
        type="button"
        onClick={onClick}
        className="min-h-10 rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-200 hover:bg-zinc-800"
      >
        Düzenle
      </button>
    </div>
  )
}

function TekrarRozeti({ tekrar }: { tekrar: GorevTekrari }) {
  return (
    <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-xs font-medium text-sky-300">
      {tekrar === 'gunluk' ? 'Her gün' : 'Her hafta'}
    </span>
  )
}

function AyrintiDetayi({ aciklama }: { aciklama: string }) {
  if (aciklama.trim() === '') return null
  return (
    <details className="group min-w-0 pl-2 sm:pl-12">
      <summary className="inline-flex min-h-10 cursor-pointer select-none items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200">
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

export function GorevSatiri({
  bolum,
  gorev,
  bugun,
  simdi,
  saatDilimi,
  ilerlemeler,
  isaretiDegistir,
  duzenle,
}: {
  bolum: GorevBolumu
  gorev: Gorev
  bugun: GunAnahtari
  simdi: Date
  saatDilimi: string
  ilerlemeler: ReadonlyMap<string, IsIlerlemesi>
  isaretiDegistir: (id: string, yapildi: boolean) => void
  duzenle: (gorev: Gorev) => void
}) {
  const bitti = gorev.yapildiMs !== null
  const isKey = isAnahtari(gorev.isAdi)
  const isIlerleme = isKey !== '' ? ilerlemeler.get(isKey) : undefined
  const neden = bolum === 'geciken' ? gecikmeNedeni(gorev, bugun, simdi) : null

  return (
    <li className="flex flex-col gap-2 rounded-xl border border-zinc-800 bg-zinc-900/60 p-2.5 sm:p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <GorevOnayKutusu
            baslik={gorev.baslik}
            bitti={bitti}
            degistir={(yapildi) => isaretiDegistir(gorev.id, yapildi)}
          />

          <div className="flex min-w-0 flex-1 flex-col gap-1 pt-2 sm:pt-0">
            <span
              className={`break-words text-sm font-medium ${
                bitti ? 'text-zinc-500 line-through' : 'text-zinc-100'
              }`}
            >
              {gorev.baslik}
            </span>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-400">
              {neden && (
                <span className="rounded bg-red-500/15 px-1.5 py-0.5 font-medium text-red-300">
                  {gecikmeMetni(neden)}
                </span>
              )}
              {gorev.tekrar !== null && <TekrarRozeti tekrar={gorev.tekrar} />}
              {isKey !== '' && (
                <span className="text-emerald-300/90">
                  {gorev.isAdi.trim()}
                  {isIlerleme ? ` ${isIlerleme.biten}/${isIlerleme.toplam}` : ''}
                </span>
              )}
              {gorev.gun !== null && <span>{tarihMetni(gorev.gun)}</span>}
              {gorev.hafta !== null && <span>{haftaPlanMetni(gorev.hafta, bugun)}</span>}
              {gorev.sonTarihMs !== null && (
                <span>{sonTarihMetni(gorev.sonTarihMs, bugun, saatDilimi)}</span>
              )}
              {gorev.tahminiDk !== null && <span>{sureMetni(gorev.tahminiDk)}</span>}
              {gorev.zorluk !== null && <span>{zorlukMetni(gorev.zorluk)}</span>}
            </div>
          </div>
        </div>

        <DuzenleDugmesi onClick={() => duzenle(gorev)} />
      </div>

      <AyrintiDetayi aciklama={gorev.aciklama} />
    </li>
  )
}

/** "Bu hafta" günlerinin altındaki kompakt görev satırı (açıklama gösterilmez). */
export function KompaktHaftaSatiri({
  gorev,
  satirGunu,
  bugun,
  simdi,
  saatDilimi,
  isaretiDegistir,
  duzenle,
}: {
  gorev: Gorev
  satirGunu: GunAnahtari
  bugun: GunAnahtari
  simdi: Date
  saatDilimi: string
  isaretiDegistir: (id: string, yapildi: boolean) => void
  duzenle: (gorev: Gorev) => void
}) {
  const bitti = gorev.yapildiMs !== null
  const temizIsAdi = gorev.isAdi.trim()
  const neden = gecikmeNedeni(gorev, bugun, simdi)

  return (
    <li className="flex items-start justify-between gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/60 p-2 sm:items-center sm:px-3">
      <div className="flex min-w-0 flex-1 items-start gap-2 sm:items-center">
        <GorevOnayKutusu
          baslik={gorev.baslik}
          bitti={bitti}
          degistir={(yapildi) => isaretiDegistir(gorev.id, yapildi)}
        />

        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 gap-y-1 pt-2 sm:pt-0">
          <span
            className={`break-words text-sm font-medium ${
              bitti ? 'text-zinc-500 line-through' : 'text-zinc-100'
            }`}
          >
            {gorev.baslik}
          </span>
          {temizIsAdi !== '' && <span className="text-xs text-emerald-300/90">{temizIsAdi}</span>}
          {gorev.sonTarihMs !== null && (
            <span className="text-xs text-zinc-400">
              {kompaktSonTarihMetni(gorev.sonTarihMs, satirGunu, bugun, saatDilimi)}
            </span>
          )}
          {neden && (
            <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-xs font-medium text-red-300">
              {gecikmeMetni(neden)}
            </span>
          )}
          {gorev.tekrar !== null && <TekrarRozeti tekrar={gorev.tekrar} />}
        </div>
      </div>

      <DuzenleDugmesi yanda onClick={() => duzenle(gorev)} />
    </li>
  )
}

/** "İşler" kutusundaki her bir kısım satırı. */
export function IsKisimSatiri({
  gorev,
  bugun,
  simdi,
  saatDilimi,
  isaretiDegistir,
  duzenle,
}: {
  gorev: Gorev
  bugun: GunAnahtari
  simdi: Date
  saatDilimi: string
  isaretiDegistir: (id: string, yapildi: boolean) => void
  duzenle: (gorev: Gorev) => void
}) {
  const bitti = gorev.yapildiMs !== null
  const neden = gecikmeNedeni(gorev, bugun, simdi)

  return (
    <li className="flex flex-col gap-2 rounded-xl border border-zinc-800/90 bg-zinc-950/50 p-2.5 sm:p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <GorevOnayKutusu
            baslik={gorev.baslik}
            bitti={bitti}
            degistir={(yapildi) => isaretiDegistir(gorev.id, yapildi)}
          />

          <div className="flex min-w-0 flex-1 flex-col gap-1 pt-2 sm:pt-0">
            <span
              className={`break-words text-sm font-medium ${
                bitti ? 'text-zinc-500 line-through' : 'text-zinc-100'
              }`}
            >
              {gorev.baslik}
            </span>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-400">
              {neden && (
                <span className="rounded bg-red-500/15 px-1.5 py-0.5 font-medium text-red-300">
                  {gecikmeMetni(neden)}
                </span>
              )}
              {gorev.tekrar !== null && <TekrarRozeti tekrar={gorev.tekrar} />}
              {gorev.gun !== null && <span>{kisaGunMetni(gorev.gun, bugun)}</span>}
              {gorev.gun === null && gorev.hafta !== null && (
                <span>{haftaPlanMetni(gorev.hafta, bugun)}</span>
              )}
              {gorev.sonTarihMs !== null && (
                <span>{sonTarihMetni(gorev.sonTarihMs, bugun, saatDilimi)}</span>
              )}
            </div>
          </div>
        </div>

        <DuzenleDugmesi onClick={() => duzenle(gorev)} />
      </div>

      <AyrintiDetayi aciklama={gorev.aciklama} />
    </li>
  )
}
