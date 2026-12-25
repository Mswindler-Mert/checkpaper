import {
  kartTamamlandiMi,
  type HaftalikPlanOzeti,
  type HayatEloSonucu,
  type Kart,
  type TempoSonucu,
} from '@checkpaper/core'

/**
 * Arkaplan görünümünün metin ve oran hesapları (saf, test edilebilir). Hedef değerlendirme ve tempo
 * kuralları `core`dadır; burada yalnızca onların sonucu ekrana uygun biçime çevrilir.
 */

export interface KartTempo {
  kart: Kart
  tempo: TempoSonucu
}

export type OdakTonu = 'tamam' | 'yolunda' | 'geride' | 'yetismez'

/** "Şimdi" satırı: `on` + vurgulu `vurgu` + `son`. */
export interface Odak {
  ton: OdakTonu
  on: string
  vurgu: string
  son: string
}

/** Süreyi "45 dk", "1 sa 05 dk" biçiminde, diğer birimleri "7.340 adım" biçiminde yazar. */
export function miktar(n: number, birim: string): string {
  if (birim === 'dk') {
    const dk = Math.max(0, Math.ceil(n))
    if (dk < 60) return `${dk} dk`
    const sa = Math.floor(dk / 60)
    const kalan = dk % 60
    return kalan === 0 ? `${sa} sa` : `${sa} sa ${String(kalan).padStart(2, '0')} dk`
  }
  const sayi = Math.max(0, Math.ceil(n)).toLocaleString('tr-TR')
  return birim ? `${sayi} ${birim}` : sayi
}

/**
 * Hedef halkasının doluluğu (`0..1`). `en_az`: değer / tam eşik. `en_cok`: kalan hak oranı
 * (veri yoksa dolu, limit aşıldıysa boş).
 */
export function halkaOrani(kart: Kart): number {
  const v = kart.deger
  if (kart.yon === 'en_az') {
    if (v === undefined) return 0
    if (kart.tamEsik <= 0) return 1
    return Math.min(1, Math.max(0, v / kart.tamEsik))
  }
  if (v === undefined) return 1
  if (kart.tamEsik <= 0) return v > 0 ? 0 : 1
  return Math.min(1, Math.max(0, 1 - v / kart.tamEsik))
}

const ONCELIK: Record<OdakTonu, number> = { yetismez: 0, geride: 1, yolunda: 2, tamam: 3 }

/**
 * Bugünkü günlük hedeflerden en acil olanı tek cümleye çevirir. Sıra: yetişmez, geride, sonra
 * kalan en_az hedef. Hepsi tamamsa kutlama cümlesi döner; günlük hedef yoksa `null`.
 */
export function odakSec(ogeler: readonly KartTempo[]): Odak | null {
  if (ogeler.length === 0) return null
  const acik = ogeler.filter((o) => !kartTamamlandiMi(o.kart))
  if (acik.length === 0) {
    return { ton: 'tamam', on: '', vurgu: 'Bugünün tüm hedefleri tamam.', son: 'Zincir uzuyor.' }
  }

  const sirali = [...acik].sort(
    (a, b) => ONCELIK[a.tempo.durum] - ONCELIK[b.tempo.durum] || a.kart.sira - b.kart.sira,
  )
  const { kart, tempo } = sirali[0]!
  const deger = kart.deger ?? 0

  if (kart.yon === 'en_cok') {
    if (tempo.durum === 'yetismez') {
      return {
        ton: 'yetismez',
        on: `${kart.baslik}: `,
        vurgu: `limit ${miktar(deger - kart.tamEsik, kart.birim)} aşıldı`,
        son: '. Bugün daha fazla açma.',
      }
    }
    if (tempo.durum === 'geride') {
      return {
        ton: 'geride',
        on: `${kart.baslik}: `,
        vurgu: `limite ${miktar(kart.tamEsik - deger, kart.birim)} kaldı`,
        son: '. Dikkat.',
      }
    }
  } else if (tempo.durum !== 'yolunda' && tempo.beklenenOran !== null) {
    const fark = tempo.beklenenOran * kart.tamEsik - deger
    if (fark > 0) {
      return {
        ton: tempo.durum,
        on: `${kart.baslik}: `,
        vurgu: `${miktar(fark, kart.birim)} geridesin`,
        son: `. Tam halka için ${miktar(kart.tamEsik - deger, kart.birim)} kaldı.`,
      }
    }
  }

  const siradaki = acik
    .filter((o) => o.kart.yon === 'en_az')
    .sort((a, b) => a.kart.sira - b.kart.sira)[0]
  if (!siradaki) {
    return { ton: 'yolunda', on: '', vurgu: 'Her şey yolunda.', son: ' Limitlerin içindesin.' }
  }
  const k = siradaki.kart
  return {
    ton: 'yolunda',
    on: '',
    vurgu: 'Her şey yolunda.',
    son: ` Sırada ${k.baslik}: ${miktar(k.tamEsik - (k.deger ?? 0), k.birim)} kaldı.`,
  }
}

/** Saate göre selam. */
export function selam(saat: number): string {
  if (saat < 5) return 'İyi geceler'
  if (saat < 12) return 'Günaydın'
  if (saat < 18) return 'İyi günler'
  return 'İyi akşamlar'
}

export interface IsaretSecenegi {
  etiket: string
  deger: number | null
  not: string
}

/** Hedef kartına tıklandığında açılan menüdeki manuel işaretleme seçeneklerini üretir. */
export function isaretSecenekleri(kart: Kart): IsaretSecenegi[] {
  let secenekler: IsaretSecenegi[]
  if (kart.metrik === 'antrenman_sayisi') {
    secenekler = [
      { etiket: 'Push yapıldı', deger: 1, not: 'Push' },
      { etiket: 'Pull yapıldı', deger: 1, not: 'Pull' },
      { etiket: 'Bacak yapıldı', deger: 1, not: 'Bacak' },
    ]
  } else if (kart.yon === 'en_az') {
    const deger = kart.tamEsik > 0 ? kart.tamEsik : 1
    secenekler = [{ etiket: `Tamamlandı (${miktar(deger, kart.birim)})`, deger, not: '' }]
  } else {
    secenekler = [{ etiket: 'Limit içinde kaldım', deger: 0, not: '' }]
  }

  if (kart.bugunManuel) {
    secenekler.push({ etiket: 'Bugünkü işareti kaldır', deger: null, not: '' })
  }
  return secenekler
}

/** Arkaplan zincir kutusundaki kompakt Hayat ELO rozet metni (ör. "ELO 1248 (+14)"). */
export function eloRozetMetni(elo: Pick<HayatEloSonucu, 'guncelElo' | 'son7GunDegisim'>): string {
  const fark = elo.son7GunDegisim > 0 ? `+${elo.son7GunDegisim}` : String(elo.son7GunDegisim)
  return `ELO ${elo.guncelElo} (${fark})`
}

/** Kritik veya limit aşımındaki ilk haftalık hedef için kısa tek satırlık ipucu üretir. */
export function haftalikKritikIpucu(plan: Pick<HaftalikPlanOzeti, 'hedefler'>): string | null {
  const adaylar = plan.hedefler.filter((h) => h.kritikGun || h.durum === 'limit_asildi')
  if (adaylar.length === 0) return null
  const secilen = adaylar.find((h) => h.arkaplandaGoster) ?? adaylar[0]
  if (!secilen) return null

  if (secilen.durum === 'limit_asildi') {
    return `${secilen.baslik}: haftalık limit aşıldı`
  }
  if (secilen.yon === 'en_cok') {
    return `${secilen.baslik}: günlük tavan ${miktar(secilen.gunlukTavanButce ?? 0, secilen.birim)}`
  }
  return `${secilen.baslik}: bugün ${miktar(secilen.bugunKalanKota || secilen.bugunOnerilenKota, secilen.birim)} kritik`
}

/** Kutular tam boyda 5 satıra sığar; zincir kutusu 3 hücre tuttuğundan geriye 7 hücre kalır. */
const TAM_BOY_HUCRE = 7

/** Açık kartlar ve (varsa) "tamamlananlar" kutusu tam boyda sığmıyorsa satırlar kısalır. */
export function bentoYogunMu(acikSayisi: number, bitenSayisi: number): boolean {
  return acikSayisi + (bitenSayisi > 0 ? 1 : 0) > TAM_BOY_HUCRE
}
