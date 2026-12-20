import { memo } from 'react'

import { selam, type Odak } from '../gorunum.ts'

const ODAK_ETIKETI: Record<Odak['ton'], string> = {
  tamam: 'BUGÜN',
  yolunda: 'ŞİMDİ',
  geride: 'ŞİMDİ',
  yetismez: 'DİKKAT',
}

export const SaatBlogu = memo(function SaatBlogu({
  simdi,
  odak,
}: {
  simdi: number
  odak: Odak | null
}) {
  const zaman = new Date(simdi)
  const saat = zaman.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
  const tarih = zaman.toLocaleDateString('tr-TR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

  return (
    <div className="saat-blogu">
      <p className="selam">{selam(zaman.getHours())}</p>
      <p className="saat">{saat}</p>
      <p className="tarih">{tarih}</p>
      {odak && (
        <div className="odak" data-ton={odak.ton}>
          <span className="odak-cizgi" />
          <div>
            <p className="odak-etiket">{ODAK_ETIKETI[odak.ton]}</p>
            <p className="odak-metin">
              {odak.on}
              <b>{odak.vurgu}</b>
              {odak.son}
            </p>
          </div>
        </div>
      )}
    </div>
  )
})
