import type { ReactNode } from 'react'

import { Gokyuzu } from '../sehir/Gokyuzu.tsx'
import { Sehir } from '../sehir/Sehir.tsx'
import { hashDegeri, type Gorunum, type Konum, type SayfaYolu } from '../yonlendirme.ts'
import { Simge } from './Simge.tsx'

const MENU: readonly { sayfa: Exclude<SayfaYolu, 'ayarlar'>; etiket: string }[] = [
  { sayfa: 'bugun', etiket: 'Bugün' },
  { sayfa: 'plan', etiket: 'Plan' },
  { sayfa: 'hedefler', etiket: 'Hedefler' },
  { sayfa: 'gecmis', etiket: 'Geçmiş' },
]

const GORUNUM_ETIKETLERI: Record<Gorunum, string> = {
  hafta: 'Hafta',
  dersler: 'Dersler',
  gunler: 'Günler',
  analiz: 'Analiz',
  ozet: 'Haftalık özet',
  genel: 'Genel',
  cihazlar: 'Cihazlar',
}

/** Üstte marka ve menü (geniş ekran), altta dört düğme (telefon). Ayarlar her ikisinde de sağ üstte. */
export function Kabuk({ sayfa, children }: { sayfa: SayfaYolu; children: ReactNode }) {
  return (
    <div className="relative">
      <Gokyuzu />
      <Sehir />
      <div className="mx-auto flex min-h-svh max-w-[85rem] flex-col px-4 pb-56 sm:px-8 sm:pb-52 lg:px-16">
        <header className="flex h-16 items-center justify-between gap-4 sm:h-[5.75rem]">
          <a
            href={hashDegeri('bugun')}
            className="rounded-lg text-2xl font-extrabold tracking-tight text-gece-100 sm:text-[1.75rem]"
          >
            CheckPaper
          </a>
          <div className="flex items-center gap-2 sm:gap-4">
            <nav aria-label="Ana menü" className="hidden items-center gap-1 sm:flex">
              {MENU.map((m) => (
                <a
                  key={m.sayfa}
                  href={hashDegeri(m.sayfa)}
                  aria-current={m.sayfa === sayfa ? 'page' : undefined}
                  className={`flex h-12 items-center rounded-xl px-5 text-lg transition-colors ${
                    m.sayfa === sayfa
                      ? 'bg-white font-bold text-gok'
                      : 'font-semibold text-gece-300 hover:bg-gece-800/60'
                  }`}
                >
                  {m.etiket}
                </a>
              ))}
            </nav>
            <a
              href={hashDegeri('ayarlar')}
              aria-label="Ayarlar"
              title="Ayarlar"
              aria-current={sayfa === 'ayarlar' ? 'page' : undefined}
              className={`flex size-12 items-center justify-center rounded-xl transition-colors ${
                sayfa === 'ayarlar' ? 'bg-white text-gok' : 'text-gece-300 hover:bg-gece-800/60'
              }`}
            >
              <Simge ad="ayarlar" />
            </a>
          </div>
        </header>

        <main className="flex-1">{children}</main>

        <nav
          aria-label="Ana menü"
          className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 gap-1 border-t-4 border-[#24508c] bg-[#04101f] px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:hidden"
        >
          {MENU.map((m) => (
            <a
              key={m.sayfa}
              href={hashDegeri(m.sayfa)}
              aria-current={m.sayfa === sayfa ? 'page' : undefined}
              className={`flex min-h-14 flex-col items-center justify-center rounded-lg text-xs leading-tight font-semibold ${
                m.sayfa === sayfa ? 'bg-isik-500 text-murekkep' : 'text-gece-400'
              }`}
            >
              <Simge ad={m.sayfa} />
              {m.etiket}
            </a>
          ))}
        </nav>
      </div>
    </div>
  )
}

/** Ekran başlığı ve varsa görünüm seçici (ör. Geçmiş: Günler, Analiz, Haftalık özet). */
export function SayfaBasligi({
  baslik,
  konum,
  gorunumler = [],
}: {
  baslik: string
  konum: Konum
  gorunumler?: readonly Gorunum[]
}) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-extrabold tracking-tight sm:text-[2.6rem] sm:leading-none">
        {baslik}
      </h1>
      {gorunumler.length > 1 && (
        <nav aria-label={`${baslik} görünümleri`} className="flex rounded-2xl bg-gece-950 p-1">
          {gorunumler.map((g) => (
            <a
              key={g}
              href={hashDegeri(konum.sayfa, g)}
              aria-current={g === konum.gorunum ? 'page' : undefined}
              className={`flex min-h-11 items-center rounded-[1.4rem] px-4 font-bold sm:px-5 ${
                g === konum.gorunum ? 'bg-isik-500 text-murekkep' : 'text-gece-100'
              }`}
            >
              {GORUNUM_ETIKETLERI[g]}
            </a>
          ))}
        </nav>
      )}
    </div>
  )
}
