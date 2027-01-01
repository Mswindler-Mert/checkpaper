/**
 * Ders raporu: çalışma sohbetinin ürettiği, panele yapıştırılan düz metin.
 *
 *   [DERS]
 *   ders: numeric | Numeric
 *   tarih: 2027-01-04 13:00
 *   tur: sinav
 *   kapsam: belli
 *   k01 | Bisection | 45 dk | bitti
 *   k02 | Simpson | 60 dk | anlatıldı | zayıf
 *   [/DERS]
 *
 * Bir metinde birden çok blok olabilir; blokların dışındaki her şey yok sayılır. Konu önce koduyla,
 * kodu yoksa adıyla eşleşir. Rapor bildirimseldir: iki kez uygulanması sonucu değiştirmez.
 */

import {
  konulariSirala,
  type Ders,
  type DersKonusu,
  type DersTuru,
  type KonuDurumu,
} from './ders.ts'
import { duvarSaatiMs, gecerliGunMu, gunAnahtariYap } from './gun.ts'
import { sonTarihCoz } from './gorev.ts'
import { saatDakika } from './saat.ts'

const KOD_DESENI = /^[a-z0-9-]{1,24}$/
const DERS_ADI_EN_COK = 60
const KONU_ADI_EN_COK = 120
const SURE_EN_COK_DK = 6000
const KONU_EN_COK = 200

export interface RaporKonusu {
  kod: string | null
  ad: string
  tahminiDk: number | null
  durum: KonuDurumu
  zayif: boolean
}

/** `undefined` alan raporda yazmıyor demektir; kayıtlı değer korunur. */
export interface DersRaporu {
  kod: string
  ad: string | undefined
  tarihMs: number | null | undefined
  tur: DersTuru | undefined
  kapsamBelli: boolean | undefined
  konular: RaporKonusu[]
}

export type RaporSonucu =
  { tamam: true; raporlar: DersRaporu[] } | { tamam: false; hatalar: string[] }

/** Türkçe harf, büyük-küçük harf ve noktalama farkını yok sayan karşılaştırma anahtarı. */
export function adAnahtari(metin: string): string {
  return metin
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Addan geçerli bir ders kodu üretir ("Comp. Org." → `comp-org`); harf yoksa `ders`. */
export function dersKoduUret(ad: string): string {
  const kod = adAnahtari(ad).replace(/ /g, '-').slice(0, 24).replace(/-+$/, '')
  return kod === '' ? 'ders' : kod
}

/** Kullanılmayan ilk `k01`, `k02`… kodu. */
export function yeniKonuKodu(kullanilan: ReadonlySet<string>): string {
  for (let i = 1; ; i += 1) {
    const kod = `k${String(i).padStart(2, '0')}`
    if (!kullanilan.has(kod)) return kod
  }
}

const DURUMLAR: Readonly<Record<string, KonuDurumu>> = {
  baslamadi: 'baslamadi',
  baslamadim: 'baslamadi',
  baslanmadi: 'baslamadi',
  anlatildi: 'anlatildi',
  yarim: 'anlatildi',
  'yarim kaldi': 'anlatildi',
  bitti: 'bitti',
  'testi gectim': 'bitti',
  'testi gecti': 'bitti',
}

/** "45 dk", "1,5 sa", "1.5 saat", "90" → dakika; boş, "-" ya da "?" → `null`; geçersiz → `undefined`. */
export function sureCoz(metin: string): number | null | undefined {
  const temiz = metin.trim().toLocaleLowerCase('tr-TR')
  if (temiz === '' || temiz === '-' || temiz === '?') return null
  const e = /^~?\s*(\d+(?:[.,]\d+)?)\s*(dk|dakika|sa|saat)?$/.exec(temiz)
  if (!e) return undefined
  const sayi = Number(e[1]!.replace(',', '.'))
  const dk = Math.round(e[2]?.startsWith('sa') ? sayi * 60 : sayi)
  return dk >= 1 && dk <= SURE_EN_COK_DK ? dk : undefined
}

function konuSatiriCoz(satir: string): RaporKonusu | string {
  const p = satir
    .replace(/^[-*•]\s*/, '')
    .split('|')
    .map((x) => x.trim())
  // Kod isteğe bağlıdır: ilk parça koda benzemiyorsa satır konu adıyla başlıyor sayılır.
  const kodluMu = p.length >= 4 && KOD_DESENI.test(p[0]!)
  const [ad = '', sure = '', durumMetni = '', ek = ''] = kodluMu ? p.slice(1) : p
  if (ad === '') return 'konu adı boş'
  if (ad.length > KONU_ADI_EN_COK) return `konu adı ${KONU_ADI_EN_COK} karakterden uzun`
  const tahminiDk = sureCoz(sure)
  if (tahminiDk === undefined) return `süre anlaşılmadı ("${sure}"); örnek: 45 dk ya da 1,5 sa`
  const durum = DURUMLAR[adAnahtari(durumMetni)]
  if (durum === undefined) {
    return `durum anlaşılmadı ("${durumMetni}"); başlamadı, anlatıldı ya da bitti olmalı`
  }
  return { kod: kodluMu ? p[0]! : null, ad, tahminiDk, durum, zayif: adAnahtari(ek) === 'zayif' }
}

function tarihCoz(metin: string, saatDilimi: string): number | null | undefined {
  if (['', '-', '?', 'belli degil', 'yok'].includes(adAnahtari(metin))) return null
  const e = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})$/.exec(metin.trim())
  if (!e || !gecerliGunMu(e[1]!)) return undefined
  try {
    return duvarSaatiMs(gunAnahtariYap(e[1]!), saatDakika(e[2]!), saatDilimi)
  } catch {
    return undefined
  }
}

function blokCoz(govde: string, saatDilimi: string, hatalar: string[]): DersRaporu | null {
  const rapor: DersRaporu = {
    kod: '',
    ad: undefined,
    tarihMs: undefined,
    tur: undefined,
    kapsamBelli: undefined,
    konular: [],
  }
  const yerel: string[] = []

  for (const ham of govde.split(/\r?\n/)) {
    const satir = ham.trim()
    if (satir === '' || /^[-=`]{3,}\w*$/.test(satir)) continue
    const alan = /^(ders|tarih|tur|tür|kapsam)\s*:\s*(.*)$/i.exec(satir)
    if (!alan) {
      if (!satir.includes('|')) {
        yerel.push(`anlaşılmayan satır: "${satir}"`)
        continue
      }
      const konu = konuSatiriCoz(satir)
      if (typeof konu === 'string') yerel.push(`"${satir}": ${konu}`)
      else rapor.konular.push(konu)
      continue
    }
    const deger = alan[2]!.trim()
    switch (adAnahtari(alan[1]!)) {
      case 'ders': {
        const [ilk = '', ikinci] = deger.split('|').map((x) => x.trim())
        rapor.kod = KOD_DESENI.test(ilk) ? ilk : dersKoduUret(ilk)
        const ad = ikinci ?? (KOD_DESENI.test(ilk) ? undefined : ilk)
        if (ilk === '' || ad === '') yerel.push('ders adı boş')
        else if (ad !== undefined && ad.length > DERS_ADI_EN_COK) {
          yerel.push(`ders adı ${DERS_ADI_EN_COK} karakterden uzun`)
        } else rapor.ad = ad
        break
      }
      case 'tarih': {
        rapor.tarihMs = tarihCoz(deger, saatDilimi)
        if (rapor.tarihMs === undefined) {
          yerel.push(`tarih anlaşılmadı ("${deger}"); örnek: 2027-01-04 13:00`)
        }
        break
      }
      case 'tur': {
        const tur = adAnahtari(deger)
        if (tur === 'sinav' || tur === 'teslim') rapor.tur = tur
        else yerel.push(`tür anlaşılmadı ("${deger}"); sinav ya da teslim olmalı`)
        break
      }
      default: {
        const kapsam = adAnahtari(deger)
        if (kapsam === 'belli') rapor.kapsamBelli = true
        else if (kapsam === 'belli degil' || kapsam === 'belirsiz') rapor.kapsamBelli = false
        else yerel.push(`kapsam anlaşılmadı ("${deger}"); belli ya da belli değil olmalı`)
      }
    }
  }

  if (rapor.kod === '') yerel.unshift('"ders:" satırı yok')
  if (rapor.konular.length > KONU_EN_COK) yerel.push(`en çok ${KONU_EN_COK} konu olabilir`)
  const kodlar = rapor.konular.flatMap((k) => (k.kod === null ? [] : [k.kod]))
  const tekrar = kodlar.find((kod, i) => kodlar.indexOf(kod) !== i)
  if (tekrar !== undefined) yerel.push(`"${tekrar}" kodu iki konuda kullanılmış`)

  const etiket = rapor.ad ?? (rapor.kod === '' ? 'Ders' : rapor.kod)
  hatalar.push(...yerel.map((h) => `${etiket}: ${h}`))
  return yerel.length === 0 ? rapor : null
}

/** Yapıştırılan metindeki bütün `[DERS]` bloklarını çözer. Tek hata varsa hiçbiri uygulanmaz. */
export function dersRaporuCoz(metin: string, saatDilimi: string): RaporSonucu {
  const hatalar: string[] = []
  const raporlar: DersRaporu[] = []
  for (const e of metin.matchAll(/\[DERS\]([\s\S]*?)\[\/DERS\]/gi)) {
    const rapor = blokCoz(e[1]!, saatDilimi, hatalar)
    if (rapor) raporlar.push(rapor)
  }
  if (raporlar.length === 0 && hatalar.length === 0) {
    hatalar.push('Metinde [DERS] ile başlayıp [/DERS] ile biten bir rapor yok.')
  }
  const kodlar = raporlar.map((r) => r.kod)
  const tekrar = kodlar.find((kod, i) => kodlar.indexOf(kod) !== i)
  if (tekrar !== undefined) hatalar.push(`"${tekrar}" dersi metinde iki kez geçiyor.`)
  return hatalar.length > 0 ? { tamam: false, hatalar } : { tamam: true, raporlar }
}

const DURUM_METNI: Readonly<Record<KonuDurumu, string>> = {
  baslamadi: 'başlamadı',
  anlatildi: 'anlatıldı',
  bitti: 'bitti',
}

/** Kayıtlı dersi rapor biçiminde yazar (`dersRaporuCoz` tersi). */
export function dersRaporuYaz(ders: Ders, saatDilimi: string): string {
  // Ayraç karakteri adda geçerse satır yanlış bölünür.
  const ad = (metin: string) => metin.replace(/\|/g, '/')
  const tarih = ders.tarihMs === null ? null : sonTarihCoz(ders.tarihMs, saatDilimi)
  return [
    '[DERS]',
    `ders: ${ders.kod} | ${ad(ders.ad)}`,
    `tarih: ${tarih ? `${tarih.tarih} ${tarih.saat}` : 'belli değil'}`,
    `tur: ${ders.tur}`,
    `kapsam: ${ders.kapsamBelli ? 'belli' : 'belli değil'}`,
    ...konulariSirala(ders.konular).map((k) =>
      [
        k.kod,
        ad(k.ad),
        k.tahminiDk === null ? '-' : `${k.tahminiDk} dk`,
        DURUM_METNI[k.durum],
        ...(k.zayif ? ['zayıf'] : []),
      ].join(' | '),
    ),
    '[/DERS]',
  ].join('\n')
}

/** Çalışma sohbetine gönderilecek, raporu bu biçimde isteyen mesaj. */
export function dersRaporuIstegi(ders: Ders, saatDilimi: string): string {
  const konuVar = ders.konular.length > 0
  return `Bu dersin durum raporunu çıkar. CheckPaper'a yapıştıracağım, o yüzden aşağıdaki biçimi aynen koru ve tek kod bloğu olarak ver.

Kurallar:
- Konu satırı: kod | konu adı | süre | durum | zayıf (son alan yalnız zorlandığım konularda yazılır).
- Süre, konunun tamamını sıfırdan çalışıp testini çözmenin benim seviyemde süresi: "45 dk" gibi.
- Durum: başlamadı, anlatıldı (anlattın ama testini geçmedim) ya da bitti (testini geçtim). Emin değilsen bitti yazma.
- ${
    konuVar
      ? 'Kayıtlı konuların kodunu ve adını değiştirme. Eksik konu varsa sona sıradaki kodla ekle.'
      : 'Sınav kapsamındaki bütün konuları çalışma sırasıyla yaz: k01, k02, k03… Her konu bir oturuşta çalışılacak büyüklükte olsun.'
  }
- Kapsamı bilmiyorsan "kapsam: belli değil" yaz, konu uydurma.

${dersRaporuYaz(ders, saatDilimi).replace('[/DERS]', konuVar ? '[/DERS]' : 'k01 | (konu adı) | 45 dk | başlamadı\n[/DERS]')}`
}

export type KonuYazimi = Omit<DersKonusu, 'id'>

export interface KonuDegisikligi {
  tur: 'yeni' | 'degisti'
  konu: KonuYazimi
  onceki: DersKonusu | null
}

export interface DersDegisikligi {
  mevcut: Ders | null
  ders: Omit<Ders, 'id' | 'konular'>
  dersDegisti: boolean
  /** Yalnızca yeni ve değişen konular. */
  konular: KonuDegisikligi[]
  /** Raporda daha geride görünen ama geri alınmayan konu adları. */
  geriAlinmayan: string[]
}

const DURUM_SIRASI: Readonly<Record<KonuDurumu, number>> = { baslamadi: 0, anlatildi: 1, bitti: 2 }

/**
 * Raporu kayıtlı derslerle karşılaştırır; yazılacak farkı döndürür. Raporda olmayan konu silinmez.
 * Eski bir rapor yeniden yapıştırılınca ilerleme kaybolmasın diye konu durumu geriye gitmez
 * (panelden elle geri alınabilir).
 */
export function dersRaporuKarsilastir(
  rapor: DersRaporu,
  dersler: readonly Ders[],
): DersDegisikligi {
  const mevcut =
    dersler.find((d) => d.kod === rapor.kod) ??
    dersler.find((d) => rapor.ad !== undefined && adAnahtari(d.ad) === adAnahtari(rapor.ad)) ??
    null
  const ders: DersDegisikligi['ders'] = {
    kod: mevcut?.kod ?? rapor.kod,
    ad: rapor.ad ?? mevcut?.ad ?? rapor.kod,
    tur: rapor.tur ?? mevcut?.tur ?? 'sinav',
    tarihMs: rapor.tarihMs === undefined ? (mevcut?.tarihMs ?? null) : rapor.tarihMs,
    kapsamBelli: rapor.kapsamBelli ?? mevcut?.kapsamBelli ?? true,
  }

  const eski = mevcut?.konular ?? []
  const kullanilan = new Set([
    ...eski.map((k) => k.kod),
    ...rapor.konular.flatMap((k) => (k.kod === null ? [] : [k.kod])),
  ])
  const eslesen = new Set<string>()
  const konular: KonuDegisikligi[] = []
  const geriAlinmayan: string[] = []

  // Kodla eşleşen satırlar önce ayrılır: adla eşleşme başka satırın konusunu kapmasın.
  const kodlaEslesen = new Set(rapor.konular.flatMap((k) => (k.kod === null ? [] : [k.kod])))

  rapor.konular.forEach((r, i) => {
    const onceki =
      eski.find((k) => k.kod === r.kod) ??
      eski.find(
        (k) =>
          !eslesen.has(k.kod) && !kodlaEslesen.has(k.kod) && adAnahtari(k.ad) === adAnahtari(r.ad),
      ) ??
      null
    let kod = onceki?.kod ?? r.kod
    if (kod === null) {
      kod = yeniKonuKodu(kullanilan)
      kullanilan.add(kod)
    }
    eslesen.add(kod)

    const geride = onceki !== null && DURUM_SIRASI[r.durum] < DURUM_SIRASI[onceki.durum]
    if (geride) geriAlinmayan.push(r.ad)
    const konu: KonuYazimi = {
      kod,
      ad: r.ad,
      sira: i + 1,
      tahminiDk: r.tahminiDk ?? onceki?.tahminiDk ?? null,
      durum: geride ? onceki.durum : r.durum,
      zayif: r.zayif,
    }
    // Kısmi rapor (ör. yalnız biten konu) kayıtlı sırayı bozmaz.
    if (onceki) konu.sira = onceki.sira
    else if (eski.length > 0) {
      konu.sira = Math.max(0, ...eski.map((k) => k.sira)) + i + 1
    }

    if (!onceki) konular.push({ tur: 'yeni', konu, onceki: null })
    else if (
      onceki.ad !== konu.ad ||
      onceki.tahminiDk !== konu.tahminiDk ||
      onceki.durum !== konu.durum ||
      onceki.zayif !== konu.zayif
    ) {
      konular.push({ tur: 'degisti', konu, onceki })
    }
  })

  return {
    mevcut,
    ders,
    dersDegisti:
      mevcut === null ||
      mevcut.ad !== ders.ad ||
      mevcut.tur !== ders.tur ||
      mevcut.tarihMs !== ders.tarihMs ||
      mevcut.kapsamBelli !== ders.kapsamBelli,
    konular,
    geriAlinmayan,
  }
}
