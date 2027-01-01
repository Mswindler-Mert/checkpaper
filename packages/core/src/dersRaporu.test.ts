import { describe, expect, it } from 'vitest'

import type { Ders } from './ders.ts'
import {
  adAnahtari,
  dersKoduUret,
  dersRaporuCoz,
  dersRaporuIstegi,
  dersRaporuKarsilastir,
  dersRaporuYaz,
  sureCoz,
  type DersDegisikligi,
} from './dersRaporu.ts'

const TZ = 'Europe/Istanbul'
const METIN = `Tamam kanka, raporun:
\`\`\`
[DERS]
ders: numeric | Numeric
tarih: 2027-01-04 13:00
tur: sinav
kapsam: belli
k01 | Bisection | 45 dk | bitti
k02 | Simpson | 1,5 sa | Anlatıldı | zayıf
k03 | Türev | - | başlamadım
[/DERS]
\`\`\`
Kolay gelsin!`

function coz(metin: string) {
  const s = dersRaporuCoz(metin, TZ)
  if (!s.tamam) throw new Error(s.hatalar.join('; '))
  return s.raporlar
}
function hatalar(metin: string) {
  const s = dersRaporuCoz(metin, TZ)
  return s.tamam ? [] : s.hatalar
}
/** Farkı kayda uygular: panelin veritabanına yazdığının bellekteki karşılığı. */
function uygula(d: DersDegisikligi): Ders {
  const konular = new Map((d.mevcut?.konular ?? []).map((k) => [k.kod, k]))
  for (const { konu } of d.konular) konular.set(konu.kod, { ...konu, id: konu.kod })
  return { ...d.ders, id: 'x', konular: [...konular.values()] }
}
const kaydet = (metin: string, dersler: Ders[] = []) =>
  uygula(dersRaporuKarsilastir(coz(metin)[0]!, dersler))

describe('rapor okuma', () => {
  it('çevresindeki sohbet metnini yok sayar, alanları ve konuları çözer', () => {
    const [r] = coz(METIN)
    expect(r).toMatchObject({ kod: 'numeric', ad: 'Numeric', tur: 'sinav', kapsamBelli: true })
    expect(r!.tarihMs).toBe(Date.parse('2027-01-04T13:00:00+03:00'))
    expect(r!.konular).toEqual([
      { kod: 'k01', ad: 'Bisection', tahminiDk: 45, durum: 'bitti', zayif: false },
      { kod: 'k02', ad: 'Simpson', tahminiDk: 90, durum: 'anlatildi', zayif: true },
      { kod: 'k03', ad: 'Türev', tahminiDk: null, durum: 'baslamadi', zayif: false },
    ])
  })

  it('kodsuz satırı, madde imini ve birden çok bloğu kabul eder', () => {
    const r = coz(
      '[DERS]\nders: Comp. Org.\nkapsam: belli değil\n[/DERS]\n[ders]\nders: itp\n- Diziler | 60 dk | bitti\n[/ders]',
    )
    expect(r.map((x) => [x.kod, x.ad, x.konular.length])).toEqual([
      ['comp-org', 'Comp. Org.', 0],
      ['itp', undefined, 1],
    ])
    expect(r[1]!.konular[0]!.kod).toBeNull()
  })

  it('hatayı sessizce yutmaz: satırı ve nedeni söyler, hiçbir bloğu vermez', () => {
    expect(hatalar('merhaba')[0]).toContain('[DERS]')
    expect(hatalar('[DERS]\nk01 | A | 5 dk | bitti\n[/DERS]')[0]).toContain('"ders:" satırı yok')
    expect(hatalar('[DERS]\nders: a\nk01 | A | çok | bitti\n[/DERS]')[0]).toContain('süre')
    expect(hatalar('[DERS]\nders: a\nk01 | A | 5 dk | belki\n[/DERS]')[0]).toContain('durum')
    expect(hatalar('[DERS]\nders: a\ntarih: 4 Ocak\n[/DERS]')[0]).toContain('tarih')
    expect(hatalar('[DERS]\nders: a\ntarih: 2027-02-31 10:00\n[/DERS]')[0]).toContain('tarih')
    expect(hatalar('[DERS]\nders: a\nbir şey\n[/DERS]')[0]).toContain('anlaşılmayan satır')
    expect(
      hatalar('[DERS]\nders: a\nk1 | A | 5 | bitti\nk1 | B | 5 | bitti\n[/DERS]')[0],
    ).toContain('iki konuda')
    expect(hatalar(METIN + METIN)[0]).toContain('iki kez')
  })

  it('süre, ad anahtarı ve ders kodu', () => {
    expect(['45 dk', '90', '1,5 sa', '2 saat', '-', '', '0 dk', 'uzun'].map(sureCoz)).toEqual([
      45,
      90,
      90,
      120,
      null,
      null,
      undefined,
      undefined,
    ])
    expect(adAnahtari('  SAYISAL Türev (Işık)')).toBe('sayisal turev isik')
    expect(dersKoduUret('Elektrik Devreleri')).toBe('elektrik-devreleri')
    expect(dersKoduUret('???')).toBe('ders')
  })
})

describe('raporu kayıtla karşılaştırma', () => {
  it('yeni dersi bütün konularıyla ekler; aynı rapor ikinci kez hiçbir şeyi değiştirmez', () => {
    const kayit = kaydet(METIN)
    expect(kayit.konular.map((k) => [k.kod, k.sira])).toEqual([
      ['k01', 1],
      ['k02', 2],
      ['k03', 3],
    ])
    const tekrar = dersRaporuKarsilastir(coz(METIN)[0]!, [kayit])
    expect([tekrar.dersDegisti, tekrar.konular, tekrar.geriAlinmayan]).toEqual([false, [], []])
  })

  it('yazılan rapor geri okununca fark çıkmaz; istek metni de kayıtlı konuları taşır', () => {
    const kayit = { ...kaydet(METIN), ad: 'Numeric | Sayısal', tarihMs: null, kapsamBelli: false }
    const geri = dersRaporuKarsilastir(coz(dersRaporuYaz(kayit, TZ))[0]!, [
      { ...kayit, ad: 'Numeric / Sayısal' },
    ])
    expect([geri.dersDegisti, geri.konular]).toEqual([false, []])
    expect(coz(dersRaporuIstegi(kayit, TZ))[0]!.konular).toHaveLength(3)
    expect(coz(dersRaporuIstegi({ ...kayit, konular: [] }, TZ))[0]!.konular).toHaveLength(1)
  })

  it('kısmi rapor öbür konulara, tarihe ve sıraya dokunmaz', () => {
    const kayit = kaydet(METIN)
    const d = dersRaporuKarsilastir(
      coz('[DERS]\nders: numeric\nk03 | Türev | 60 dk | bitti\n[/DERS]')[0]!,
      [kayit],
    )
    expect(d.dersDegisti).toBe(false)
    expect(d.konular).toHaveLength(1)
    expect(d.konular[0]!.konu).toMatchObject({ kod: 'k03', sira: 3, durum: 'bitti', tahminiDk: 60 })
    expect(uygula(d).konular).toHaveLength(3)
  })

  it('konu adı değişse de kod aynıysa aynı konudur', () => {
    const d = dersRaporuKarsilastir(
      coz('[DERS]\nders: numeric\nk02 | Simpson kuralı | 90 dk | bitti\n[/DERS]')[0]!,
      [kaydet(METIN)],
    )
    expect(d.konular).toMatchObject([
      { tur: 'degisti', konu: { kod: 'k02', ad: 'Simpson kuralı' } },
    ])
  })

  it('kodsuz konu adla eşleşir; bulunamazsa boş bir kodla yeni konu olur', () => {
    const d = dersRaporuKarsilastir(
      coz('[DERS]\nders: numeric\nSIMPSON | 90 dk | bitti\nIEEE 754 | 60 dk | bitti\n[/DERS]')[0]!,
      [kaydet(METIN)],
    )
    expect(d.konular.map((k) => [k.tur, k.konu.kod, k.konu.sira])).toEqual([
      ['degisti', 'k02', 2],
      ['yeni', 'k04', 5],
    ])
  })

  it('eski rapor ilerlemeyi geri almaz ve bunu bildirir', () => {
    const d = dersRaporuKarsilastir(
      coz('[DERS]\nders: numeric\nk01 | Bisection | 45 dk | başlamadı\n[/DERS]')[0]!,
      [kaydet(METIN)],
    )
    expect([d.konular, d.geriAlinmayan]).toEqual([[], ['Bisection']])
  })

  it('ders kodu farklı ama adı aynıysa ikinci ders açılmaz', () => {
    const d = dersRaporuKarsilastir(coz('[DERS]\nders: sayisal | numeric\n[/DERS]')[0]!, [
      kaydet(METIN),
    ])
    expect([d.mevcut?.kod, d.ders.kod]).toEqual(['numeric', 'numeric'])
  })
})
