import { memo } from 'react'

import type { BaglantiHataNedeni } from '../veri/istemci.ts'
import type { GorunumDurumu } from '../veri/useArkaplanVerisi.ts'
import { baglantiHatasiBasligi, gecenSureMetni, sonrakiDenemeMetni } from './durumMetni.ts'

type KartDurumu = Exclude<GorunumDurumu, 'tamam'>
type DurumTonu = 'amber' | 'rose' | 'vurgu'

const DURUM_MESAJLARI: Record<Exclude<KartDurumu, 'cevrimdisi'>, string> = {
  anahtar_yok: "Cihaz anahtarı yok: Lively'de Customise menüsünden gir.",
  anahtar_gecersiz: 'Cihaz anahtarı biçimi geçersiz (ck_ ile başlamalı).',
  sunucu_yok: 'Sunucu adresi eksik ya da geçersiz (https://<proje-ref>.supabase.co).',
  yukleniyor: 'Yükleniyor…',
  yetkisiz: 'Anahtar geçersiz ya da iptal edildi. Panelden yenisini oluştur.',
}

function durumTonu(durum: KartDurumu): DurumTonu {
  if (durum === 'cevrimdisi') return 'amber'
  if (durum === 'yetkisiz' || durum === 'anahtar_gecersiz' || durum === 'sunucu_yok') return 'rose'
  return 'vurgu'
}

export const DurumSatiri = memo(function DurumSatiri({
  durum,
  alindi,
  simdi,
  saatSapmasi,
  baglantiHatasi,
  sonrakiDeneme,
  yenileniyor,
  onYenile,
}: {
  durum: GorunumDurumu
  alindi: number | null
  simdi: number
  saatSapmasi: boolean
  baglantiHatasi: BaglantiHataNedeni | null
  sonrakiDeneme: number | null
  yenileniyor: boolean
  onYenile: () => void
}) {
  if (durum === 'tamam') {
    return (
      <div className="durum-kapsayici">
        <div className="durum-satir">
          <span aria-hidden className="durum-nokta" data-ton="tamam" />
          <span>
            {alindi !== null ? `Son güncelleme ${gecenSureMetni(alindi, simdi)}` : 'Güncel'}
          </span>
          <button
            type="button"
            disabled={yenileniyor}
            className="durum-dugme-ince"
            onClick={onYenile}
          >
            {yenileniyor ? 'Yenileniyor…' : 'Yenile'}
          </button>
        </div>
        {saatSapmasi && (
          <p className="saat-uyari" role="status">
            <span aria-hidden className="durum-nokta" data-ton="amber" />
            <span>Cihaz saati sunucu saatinden 5 dk&apos;dan fazla farklı.</span>
          </p>
        )}
      </div>
    )
  }

  const ton = durumTonu(durum)
  const hataMi = ton === 'rose'
  const baslik =
    durum === 'cevrimdisi'
      ? baglantiHatasiBasligi(baglantiHatasi, alindi !== null)
      : DURUM_MESAJLARI[durum]

  const altParcalar: string[] = []
  if (alindi !== null) {
    altParcalar.push(`Son güncelleme ${gecenSureMetni(alindi, simdi)}`)
  }
  if (durum === 'cevrimdisi' && !yenileniyor) {
    const deneme = sonrakiDenemeMetni(sonrakiDeneme, simdi)
    if (deneme) altParcalar.push(deneme)
  }

  return (
    <div className="durum-kapsayici">
      <div role={hataMi ? 'alert' : 'status'} className="durum-kart" data-ton={ton}>
        <div className="durum-icerik">
          <span aria-hidden className="durum-nokta" data-ton={ton} />
          <div className="min-w-0">
            <p className="durum-baslik">{baslik}</p>
            {altParcalar.length > 0 && <p className="durum-alt">{altParcalar.join(' · ')}</p>}
          </div>
        </div>
        {durum === 'cevrimdisi' && (
          <button type="button" disabled={yenileniyor} className="durum-dugme" onClick={onYenile}>
            {yenileniyor ? 'Yenileniyor…' : 'Tekrar dene'}
          </button>
        )}
      </div>
      {saatSapmasi && (
        <p className="saat-uyari" role="status">
          <span aria-hidden className="durum-nokta" data-ton="amber" />
          <span>Cihaz saati sunucu saatinden 5 dk&apos;dan fazla farklı.</span>
        </p>
      )}
    </div>
  )
})
