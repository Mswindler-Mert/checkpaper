import type { Kart } from '@checkpaper/core'

/** Kartın sonucunu, günün kapanıp kapanmadığına ve değerin kesinliğine göre Türkçe etikete çevirir. */
export function sonucEtiketi(kart: Kart, gunKapandi: boolean): { metin: string; sinif: string } {
  if (kart.deger === undefined) {
    return {
      metin: gunKapandi ? 'Veri yok' : 'Bekliyor',
      sinif: 'bg-gece-800 text-gece-300',
    }
  }
  if (kart.sonuc === 'tam') {
    return {
      metin: kart.kesin ? 'Tam' : 'Şimdilik tam',
      sinif: 'bg-isik-500/20 text-isik-300',
    }
  }
  if (kart.sonuc === 'bronz') {
    return {
      metin: kart.kesin ? 'Bronz' : 'Şimdilik bronz',
      sinif: 'bg-bronz-500/20 text-bronz-300',
    }
  }
  if (kart.yon === 'en_cok') {
    return { metin: 'Limit aşıldı', sinif: 'bg-mercan-500/20 text-mercan-300' }
  }
  return gunKapandi && kart.kesin
    ? { metin: 'Yapılmadı', sinif: 'bg-mercan-500/20 text-mercan-300' }
    : { metin: 'Devam ediyor', sinif: 'bg-gece-800 text-gece-300' }
}
