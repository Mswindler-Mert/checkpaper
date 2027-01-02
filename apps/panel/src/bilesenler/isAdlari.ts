import { isAnahtari, type Ders, type Gorev } from '@checkpaper/core'

/** Dersler önce, sonra görevlerde geçen diğer iş adları; büyük-küçük harf farkı tek sayılır. */
export function isAdlariniTopla(dersler: readonly Ders[], gorevler: readonly Gorev[]): string[] {
  const adlar = new Map<string, string>()
  for (const ad of [...dersler.map((d) => d.ad), ...gorevler.map((g) => g.isAdi)]) {
    const anahtar = isAnahtari(ad)
    if (anahtar !== '' && !adlar.has(anahtar)) adlar.set(anahtar, ad.trim())
  }
  return [...adlar.values()]
}
