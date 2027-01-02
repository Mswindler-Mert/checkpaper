import {
  aktifGun,
  durumOzeti,
  gorevOzeti,
  type DurumOzeti,
  type Girdi,
  type Gorev,
  type GorevAyarlari,
  type GunAnahtari,
} from '@checkpaper/core'

export type GorevOzetiSonucu = ReturnType<typeof gorevOzeti>

interface OnbellekGirdisi {
  bugun: GunAnahtari
  ozet: DurumOzeti
}

const OZET_ONBELLEGI = new WeakMap<Girdi, OnbellekGirdisi>()

interface GorevOnbellekGirdisi {
  bugun: GunAnahtari
  ayarlarAnahtari: string
  sonrakiSonTarihMs: number
  /** Saat geri alınırsa (ör. eşitleme) "Gecikti" takılı kalmasın. */
  hesapMs: number
  ozet: GorevOzetiSonucu
}

const GOREV_OZET_ONBELLEGI = new WeakMap<readonly Gorev[], GorevOnbellekGirdisi>()

/**
 * `durumOzeti` yalnızca `girdi` referansına ve gösterilen güne (`aktifGun`) bağlıdır.
 * Aynı gün içindeki dakikalık saat/tempo yenilemelerinde aynı `DurumOzeti` referansını döndürür;
 * gün dönümünde (04:00; gece bloğu sürüyorsa blok bitince, en geç 07:00) veya yeni `Girdi` geldiğinde yeniden hesaplar.
 */
export function ozetAl(girdi: Girdi, simdiMs: number): DurumOzeti {
  const zaman = new Date(simdiMs)
  const bugunGunu = aktifGun(zaman, girdi.ayarlar, girdi.oturumlar)
  const kayit = OZET_ONBELLEGI.get(girdi)
  if (kayit && kayit.bugun === bugunGunu) {
    return kayit.ozet
  }
  const ozet = durumOzeti(girdi, zaman)
  OZET_ONBELLEGI.set(girdi, { bugun: bugunGunu, ozet })
  return ozet
}

/**
 * `gorevOzeti` sonucunu önbelleğe alır; gün dönümünde, ayarlar değiştiğinde veya bitmemiş bir
 * görevin `sonTarihMs` sınırı geçildiğinde yeniden hesaplar.
 */
export function gorevOzetiAl(
  gorevler: readonly Gorev[],
  bugun: GunAnahtari,
  simdiMs: number,
  ayarlar: GorevAyarlari,
): GorevOzetiSonucu {
  const ayarlarAnahtari = `${ayarlar.gunBaslangici}|${ayarlar.saatDilimi}`
  const kayit = GOREV_OZET_ONBELLEGI.get(gorevler)
  if (
    kayit &&
    kayit.bugun === bugun &&
    kayit.ayarlarAnahtari === ayarlarAnahtari &&
    simdiMs >= kayit.hesapMs &&
    simdiMs < kayit.sonrakiSonTarihMs
  ) {
    return kayit.ozet
  }

  let sonrakiSonTarihMs = Number.POSITIVE_INFINITY
  for (const g of gorevler) {
    if (g.yapildiMs === null && g.sonTarihMs !== null && g.sonTarihMs > simdiMs) {
      sonrakiSonTarihMs = Math.min(sonrakiSonTarihMs, g.sonTarihMs)
    }
  }

  const ozet = gorevOzeti(gorevler, bugun, new Date(simdiMs), ayarlar)
  GOREV_OZET_ONBELLEGI.set(gorevler, {
    bugun,
    ayarlarAnahtari,
    sonrakiSonTarihMs,
    hesapMs: simdiMs,
    ozet,
  })
  return ozet
}
