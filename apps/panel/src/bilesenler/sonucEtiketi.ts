import type { Kart } from '@checkpaper/core'

/** Kartın sonucunu, günün kapanıp kapanmadığına ve değerin kesinliğine göre Türkçe etikete çevirir. */
export function sonucEtiketi(kart: Kart, gunKapandi: boolean): { metin: string; sinif: string } {
  if (kart.deger === undefined) {
    return {
      metin: gunKapandi ? 'Veri yok' : 'Bekliyor',
      sinif: 'bg-zinc-800 text-zinc-300',
    }
  }
  if (kart.sonuc === 'tam') {
    return {
      metin: kart.kesin ? 'Tam' : 'Şimdilik tam',
      sinif: 'bg-emerald-500/20 text-emerald-300',
    }
  }
  if (kart.sonuc === 'bronz') {
    return {
      metin: kart.kesin ? 'Bronz' : 'Şimdilik bronz',
      sinif: 'bg-amber-500/20 text-amber-300',
    }
  }
  if (kart.yon === 'en_cok') {
    return { metin: 'Limit aşıldı', sinif: 'bg-red-500/20 text-red-300' }
  }
  return gunKapandi && kart.kesin
    ? { metin: 'Yapılmadı', sinif: 'bg-red-500/20 text-red-300' }
    : { metin: 'Devam ediyor', sinif: 'bg-zinc-800 text-zinc-300' }
}
