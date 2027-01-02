import { odakAdresi } from './odak.ts'

/**
 * Heatmap'in odak kutusunu yeni sekmede dolu açar. Adres bu bilgisayarı gösterdiği için
 * dokunmatik cihazda ve dar ekranda görünmez.
 */
export function OdakDugmesi({ ad, dakika }: { ad: string; dakika: number | null }) {
  const adres = odakAdresi(ad, dakika)
  if (adres === null) return null
  return (
    <a
      href={adres}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${ad.trim()} için Heatmap'te odaklan`}
      className="hidden min-h-10 items-center rounded-xl bg-gece-800 px-3.5 text-sm font-bold text-gece-100 hover:bg-gece-700 sm:pointer-fine:inline-flex"
    >
      Odaklan
    </a>
  )
}
