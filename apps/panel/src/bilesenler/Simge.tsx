export type SimgeAdi = 'bugun' | 'plan' | 'hedefler' | 'gecmis' | 'ayarlar'

const YOLLAR: Record<SimgeAdi, string> = {
  // ay
  bugun: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z',
  // takvim
  plan: 'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2ZM4 10h16M8 3v4M16 3v4',
  // nişan
  hedefler: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 12h.01',
  // binalar
  gecmis: 'M4 21V10h6v11M10 21V4h7v17M17 21v-8h3v8M2.5 21h19M13 8h1M13 12h1M13 16h1',
  // sürgüler (çizimlerdeki ayar simgesi)
  ayarlar:
    'M4 7h9M19 7h1M16 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM4 17h1M11 17h9M8 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
}

export function Simge({ ad, className = 'size-6' }: { ad: SimgeAdi; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d={YOLLAR[ad]} />
    </svg>
  )
}
