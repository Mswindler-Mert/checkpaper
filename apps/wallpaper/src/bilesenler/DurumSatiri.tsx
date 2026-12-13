import type { GorunumDurumu } from '../veri/useArkaplanVerisi.ts'

const MESAJLAR: Record<GorunumDurumu, string> = {
  anahtar_yok: "Cihaz anahtarı yok: Lively'de Customise menüsünden gir.",
  anahtar_gecersiz: 'Cihaz anahtarı biçimi geçersiz (ck_ ile başlamalı).',
  sunucu_yok: 'Sunucu adresi eksik ya da geçersiz (https://<proje-ref>.supabase.co).',
  yukleniyor: 'Yükleniyor…',
  tamam: '',
  cevrimdisi: 'Çevrimdışı — son bilinen veri gösteriliyor.',
  yetkisiz: 'Anahtar geçersiz ya da iptal edildi. Panelden yenisini oluştur.',
}

function gecenSure(alindi: number, simdi: number): string {
  const dk = Math.max(0, Math.round((simdi - alindi) / 60_000))
  return dk < 1 ? 'az önce' : `${dk} dk önce`
}

export function DurumSatiri({
  durum,
  alindi,
  simdi,
  saatSapmasi,
}: {
  durum: GorunumDurumu
  alindi: number | null
  simdi: number
  saatSapmasi: boolean
}) {
  const mesaj =
    durum === 'tamam' && alindi !== null
      ? `Son güncelleme ${gecenSure(alindi, simdi)}`
      : durum === 'cevrimdisi' && alindi !== null
        ? `${MESAJLAR.cevrimdisi} (${gecenSure(alindi, simdi)})`
        : MESAJLAR[durum]
  const uyari = durum === 'yetkisiz' || durum === 'cevrimdisi'

  return (
    <div className="flex shrink-0 flex-col gap-1 text-[0.72rem]">
      <p className={uyari ? 'text-amber-300' : 'text-zinc-400'}>{mesaj}</p>
      {saatSapmasi && (
        <p className="text-amber-300">Cihaz saati sunucu saatinden 5 dk'dan fazla farklı.</p>
      )}
    </div>
  )
}
