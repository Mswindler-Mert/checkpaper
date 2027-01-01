import type { GunAnahtari } from '@checkpaper/core'
import type { ReactNode } from 'react'

import { useOturum } from '../oturum/oturumBaglami.ts'
import { sayfaHashDegeri, type SayfaYolu } from '../yonlendirme.ts'

const SEKMELER: readonly { yol: SayfaYolu; etiket: string }[] = [
  { yol: 'bugun', etiket: 'Bugün' },
  { yol: 'gorevler', etiket: 'Görevler' },
  { yol: 'dersler', etiket: 'Dersler' },
  { yol: 'hedefler', etiket: 'Hedefler' },
  { yol: 'gecmis', etiket: 'Geçmiş' },
  { yol: 'analiz', etiket: 'Analiz' },
  { yol: 'ozet', etiket: 'Haftalık özet' },
  { yol: 'cihazlar', etiket: 'Cihazlar' },
  { yol: 'ayarlar', etiket: 'Ayarlar' },
]

export function Kabuk({
  aktifYol,
  yolaGit,
  bugun,
  children,
}: {
  aktifYol: SayfaYolu
  yolaGit: (yol: SayfaYolu) => void
  bugun: GunAnahtari
  children: ReactNode
}) {
  const { oturum, cikisYap } = useOturum()

  return (
    <div className="mx-auto flex min-h-svh max-w-3xl flex-col px-4 py-5 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">Checkpaper</h1>
          <p className="text-xs text-zinc-400">
            Mantıksal gün: <span className="font-mono text-zinc-300">{bugun}</span> ·{' '}
            <span>{oturum.user.email}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => void cikisYap()}
          className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-zinc-300 transition hover:border-zinc-700 hover:bg-zinc-900"
        >
          Çıkış yap
        </button>
      </header>

      <nav
        aria-label="Ana gezinme"
        className="mt-3 flex flex-wrap gap-1.5 border-b border-zinc-800/80 pb-3"
      >
        {SEKMELER.map((sekme) => {
          const aktif = sekme.yol === aktifYol
          return (
            <a
              key={sekme.yol}
              href={sayfaHashDegeri(sekme.yol)}
              onClick={(o) => {
                o.preventDefault()
                yolaGit(sekme.yol)
              }}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                aktif
                  ? 'bg-emerald-500 text-zinc-950'
                  : 'text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100'
              }`}
            >
              {sekme.etiket}
            </a>
          )
        })}
      </nav>

      <main className="mt-5 flex-1">{children}</main>
    </div>
  )
}
