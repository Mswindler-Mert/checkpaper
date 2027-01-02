import {
  gecerliGunMu,
  gunAnahtari,
  gunEkle,
  gunPenceresiMs,
  haftaBaslangici,
  sonTarihCoz,
  sonTarihYap,
  type Ayarlar,
  type Gorev,
  type GorevGirdisi,
  type GunAnahtari,
} from '@checkpaper/core'

export type HizliGun = 'bugun' | 'yarin' | 'hafta' | 'gun'
export type GorevPlani = Pick<GorevGirdisi, 'gun' | 'hafta'>
type SaatAyarlari = Pick<Ayarlar, 'gunBaslangici' | 'saatDilimi'>

export interface HizliSecim {
  baslik: string
  gun: HizliGun
  /** Yalnız `gun === 'gun'` iken kullanılır. */
  tarih: string
  /** `SS:dd` ya da boş. */
  saat: string
  dk: number | null
  ders: string
}

/** Seçilen düğmenin karşılığı; "Bir gün" seçili ama tarih geçersizse `null`. */
export function hizliPlan(
  secim: Pick<HizliSecim, 'gun' | 'tarih'>,
  bugun: GunAnahtari,
): GorevPlani | null {
  if (secim.gun === 'bugun') return { gun: bugun, hafta: null }
  if (secim.gun === 'yarin') return { gun: gunEkle(bugun, 1), hafta: null }
  if (secim.gun === 'hafta') return { gun: null, hafta: haftaBaslangici(bugun) }
  return gecerliGunMu(secim.tarih) ? { gun: secim.tarih, hafta: null } : null
}

/** Günün içindeki saat: gün 04:00'te başlıyorsa "bugün 01:00" ertesi takvim gününün gecesidir. */
function gundekiAn(gun: GunAnahtari, saat: string, ayarlar: SaatAyarlari): number {
  const takvim = saat < ayarlar.gunBaslangici ? gunEkle(gun, 1) : gun
  return sonTarihYap(takvim, saat, ayarlar.saatDilimi)
}

/** Hazır seçeneklerden görev; başlık ya da gün eksikse `null`. Yazılan metin yorumlanmaz. */
export function hizliGirdi(
  secim: HizliSecim,
  bugun: GunAnahtari,
  ayarlar: SaatAyarlari,
): GorevGirdisi | null {
  const baslik = secim.baslik.trim()
  const plan = hizliPlan(secim, bugun)
  if (baslik === '' || !plan) return null
  return {
    baslik,
    isAdi: secim.ders,
    aciklama: '',
    ...plan,
    sonTarihMs: plan.gun && secim.saat ? gundekiAn(plan.gun, secim.saat, ayarlar) : null,
    tahminiDk: secim.dk,
    zorluk: null,
    tekrar: null,
  }
}

export function gorevGirdisi(gorev: Gorev): GorevGirdisi {
  const { baslik, isAdi, aciklama, gun, hafta, sonTarihMs, tahminiDk, zorluk, tekrar } = gorev
  return { baslik, isAdi, aciklama, gun, hafta, sonTarihMs, tahminiDk, zorluk, tekrar }
}

/**
 * Geciken görevi yeni güne alır. Henüz geçmemiş son tarih aynen kalır ve görev onun ötesine alınmaz.
 * Geçmiş son tarih, saati korunarak yeni güne taşınır (o saat de geçtiyse günün sonuna).
 */
export function gorevTasi(
  gorev: Gorev,
  hedefGun: GunAnahtari,
  simdiMs: number,
  ayarlar: SaatAyarlari,
): GorevGirdisi {
  const girdi = { ...gorevGirdisi(gorev), gun: hedefGun, hafta: null }
  if (gorev.sonTarihMs === null) return girdi
  if (gorev.sonTarihMs > simdiMs) {
    const sonGun = gunAnahtari(
      new Date(gorev.sonTarihMs),
      ayarlar.gunBaslangici,
      ayarlar.saatDilimi,
    )
    return { ...girdi, gun: sonGun < hedefGun ? sonGun : hedefGun }
  }
  const { saat } = sonTarihCoz(gorev.sonTarihMs, ayarlar.saatDilimi)
  const ayniSaat = gundekiAn(hedefGun, saat, ayarlar)
  const aksamSonu = sonTarihYap(hedefGun, '23:59', ayarlar.saatDilimi)
  const gunSonu = gunPenceresiMs(hedefGun, ayarlar).bitisMs - 60_000
  const sonTarihMs =
    ayniSaat > simdiMs
      ? ayniSaat
      : aksamSonu > simdiMs
        ? aksamSonu
        : gunSonu > simdiMs
          ? gunSonu
          : null
  return { ...girdi, sonTarihMs }
}
