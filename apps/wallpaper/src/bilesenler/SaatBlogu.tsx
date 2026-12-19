import { useEffect, useState } from 'react'

import { selam, type Odak } from '../gorunum.ts'

/** Saat dakika başına hizalı yenilenir (Lively duraklatınca zamanlayıcı donar, devamda düzelir). */
function useDakika(): Date {
  const [simdi, setSimdi] = useState(() => new Date())
  useEffect(() => {
    let zamanlayici: number
    const kur = () => {
      const kalan = 60_000 - (Date.now() % 60_000) + 50
      zamanlayici = window.setTimeout(() => {
        setSimdi(new Date())
        kur()
      }, kalan)
    }
    kur()
    return () => window.clearTimeout(zamanlayici)
  }, [])
  return simdi
}

const ODAK_ETIKETI: Record<Odak['ton'], string> = {
  tamam: 'BUGÜN',
  yolunda: 'ŞİMDİ',
  geride: 'ŞİMDİ',
  yetismez: 'DİKKAT',
}

export function SaatBlogu({ odak }: { odak: Odak | null }) {
  const simdi = useDakika()
  const saat = simdi.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
  const tarih = simdi.toLocaleDateString('tr-TR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })

  return (
    <div className="saat-blogu">
      <p className="selam">{selam(simdi.getHours())}</p>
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
}
