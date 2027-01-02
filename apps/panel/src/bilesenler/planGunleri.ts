import {
  gorevleriGrupla,
  gunAnahtari,
  gunEkle,
  sonTarihCoz,
  type Ayarlar,
  type Ders,
  type Gorev,
  type GunAnahtari,
} from '@checkpaper/core'

export const PLAN_GUN_SAYISI = 7

export interface PlanDersi {
  id: string
  ad: string
  tur: Ders['tur']
  saat: string
}

export interface PlanGunu {
  gun: GunAnahtari
  dersler: PlanDersi[]
  gorevler: Gorev[]
}

export interface Plan {
  geciken: Gorev[]
  /** Bugünden başlayan yedi gün; bugün hep vardır, diğerleri yalnız doluysa. */
  gunler: PlanGunu[]
  /** Bu haftaya yazılmış, günü belli olmayanlar. */
  hafta: Gorev[]
  sonra: Gorev[]
  biten: Gorev[]
}

/** Görev ve dersleri tek plana dizer: her iş yalnız bir yerde görünür. */
export function planGunleri(
  gorevler: readonly Gorev[],
  dersler: readonly Ders[],
  bugun: GunAnahtari,
  simdi: Date,
  ayarlar: Pick<Ayarlar, 'gunBaslangici' | 'saatDilimi'>,
): Plan {
  const gruplar = gorevleriGrupla(gorevler, bugun, simdi, ayarlar)
  const anahtar = (ms: number) =>
    gunAnahtari(new Date(ms), ayarlar.gunBaslangici, ayarlar.saatDilimi)
  const acik = (g: Gorev) => g.yapildiMs === null

  const gunler = new Map<GunAnahtari, PlanGunu>(
    Array.from({ length: PLAN_GUN_SAYISI }, (_, i) => {
      const gun = gunEkle(bugun, i)
      return [gun, { gun, dersler: [], gorevler: [] }]
    }),
  )
  gunler.get(bugun)?.gorevler.push(...gruplar.bugun.filter(acik))

  const hafta: Gorev[] = []
  const sonra: Gorev[] = []
  for (const g of [...gruplar.hafta, ...gruplar.sonra].filter(acik)) {
    const gun = g.gun ?? (g.sonTarihMs === null ? null : anahtar(g.sonTarihMs))
    const yer = gun === null ? undefined : gunler.get(gun)
    if (yer) yer.gorevler.push(g)
    else if (gun === null && gruplar.hafta.includes(g)) hafta.push(g)
    else sonra.push(g)
  }

  const tarihli = dersler.flatMap((d) => (d.tarihMs === null ? [] : [{ ...d, ms: d.tarihMs }]))
  for (const d of tarihli.sort((a, b) => a.ms - b.ms)) {
    gunler.get(anahtar(d.ms))?.dersler.push({
      id: d.id,
      ad: d.ad,
      tur: d.tur,
      saat: sonTarihCoz(d.ms, ayarlar.saatDilimi).saat,
    })
  }

  const biten = [...gruplar.bugun, ...gruplar.hafta, ...gruplar.sonra, ...gruplar.biten]
    .filter((g) => !acik(g))
    .sort((a, b) => {
      const fark = (b.yapildiMs ?? 0) - (a.yapildiMs ?? 0)
      if (fark !== 0) return fark
      if (a.olusturulduMs !== b.olusturulduMs) return a.olusturulduMs - b.olusturulduMs
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
    })

  return {
    geciken: gruplar.geciken,
    gunler: [...gunler.values()].filter(
      (g) => g.gun === bugun || g.gorevler.length + g.dersler.length > 0,
    ),
    hafta,
    sonra,
    biten,
  }
}
