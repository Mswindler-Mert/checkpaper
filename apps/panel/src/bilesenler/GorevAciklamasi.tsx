import { aciklamaBloklari } from './aciklamaBloklari.ts'

/** Görev açıklamasını paragraf, liste ve yatay kaydırılabilir tablo blokları olarak çizer. */
export function GorevAciklamasi({ aciklama }: { aciklama: string }) {
  const bloklar = aciklamaBloklari(aciklama)
  if (bloklar.length === 0) return null

  return (
    <div className="flex min-w-0 flex-col gap-2 text-xs leading-relaxed text-zinc-300">
      {bloklar.map((blok, indeks) => {
        if (blok.tip === 'paragraf') {
          return (
            <p key={indeks} className="whitespace-pre-line break-words">
              {blok.metin}
            </p>
          )
        }

        if (blok.tip === 'liste') {
          return (
            <ul key={indeks} className="list-disc space-y-1 pl-4">
              {blok.maddeler.map((madde, mIndeks) => (
                <li key={mIndeks} className="break-words">
                  {madde}
                </li>
              ))}
            </ul>
          )
        }

        return (
          <div
            key={indeks}
            className="w-full max-w-full overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950/60"
          >
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-900/80 text-zinc-200">
                  {blok.basliklar.map((baslik, bIndeks) => (
                    <th key={bIndeks} className="px-2.5 py-1.5 font-medium break-words">
                      {baslik}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80">
                {blok.satirlar.map((satir, sIndeks) => (
                  <tr key={sIndeks}>
                    {satir.map((hucre, hIndeks) => (
                      <td
                        key={hIndeks}
                        className="px-2.5 py-1.5 align-top text-zinc-300 break-words"
                      >
                        {hucre}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      })}
    </div>
  )
}
