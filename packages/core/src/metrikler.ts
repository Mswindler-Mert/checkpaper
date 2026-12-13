import type { OturumKategorisi, Periyot, Yon } from './tipler.ts'

export const METRIK_DESENI = /^[a-z0-9_:.]{1,60}$/

export type MetrikBirimi = 'adim' | 'dk' | 'adet' | 'evet'
export type OtomatikKaynakAsamasi = 'm1_manuel' | 'm2_oturum' | 'm3_api' | 'm5_android'
export type OturumPencereTuru = 'tam_gun' | 'gece'

export interface OturumMetrikKurali {
  kategori?: OturumKategorisi
  kanonikUygulama?: string
  pencere: OturumPencereTuru
}

export interface MetrikTanimi {
  metrik: string
  etiket: string
  birim: MetrikBirimi
  birimEtiketi: string
  onerilenPeriyot: Periyot
  onerilenYon: Yon
  yalnizcaTik: boolean
  /** `daily_metrics` tablosunda birden çok kaynak varsa azalan öncelik sırası. */
  kaynakOnceligi: readonly string[]
  oturumKurali?: OturumMetrikKurali
  otomatikAsama: OtomatikKaynakAsamasi
}

export const METRIK_KAYITLARI: readonly MetrikTanimi[] = Object.freeze([
  {
    metrik: 'adim',
    etiket: 'Adım',
    birim: 'adim',
    birimEtiketi: 'adım',
    onerilenPeriyot: 'gunluk',
    onerilenYon: 'en_az',
    yalnizcaTik: false,
    kaynakOnceligi: ['health_connect'],
    otomatikAsama: 'm5_android',
  },
  {
    metrik: 'uyku_dk',
    etiket: 'Uyku süresi',
    birim: 'dk',
    birimEtiketi: 'dk',
    onerilenPeriyot: 'gunluk',
    onerilenYon: 'en_az',
    yalnizcaTik: false,
    kaynakOnceligi: ['health_connect'],
    otomatikAsama: 'm5_android',
  },
  {
    metrik: 'ders_dk',
    etiket: 'Ders / aktif süre',
    birim: 'dk',
    birimEtiketi: 'dk',
    onerilenPeriyot: 'gunluk',
    onerilenYon: 'en_az',
    yalnizcaTik: false,
    kaynakOnceligi: [],
    oturumKurali: { kategori: 'ders', pencere: 'tam_gun' },
    otomatikAsama: 'm2_oturum',
  },
  {
    metrik: 'satranc_dk',
    etiket: 'Satranç çalışması',
    birim: 'dk',
    birimEtiketi: 'dk',
    onerilenPeriyot: 'gunluk',
    onerilenYon: 'en_az',
    yalnizcaTik: false,
    // Yalnızca Heatmap oturumlarından gelir. Chess.com verisi ayrı `satranc_oyun` metriğidir (çift sayım olmaz).
    kaynakOnceligi: [],
    oturumKurali: { kategori: 'satranc', pencere: 'tam_gun' },
    otomatikAsama: 'm2_oturum',
  },
  {
    metrik: 'satranc_oyun',
    etiket: 'Satranç oyun sayısı (Chess.com)',
    birim: 'adet',
    birimEtiketi: 'oyun',
    onerilenPeriyot: 'gunluk',
    onerilenYon: 'en_az',
    yalnizcaTik: false,
    kaynakOnceligi: ['chess_com'],
    otomatikAsama: 'm3_api',
  },
  {
    metrik: 'sosyal_dk',
    etiket: 'Sosyal medya toplamı',
    birim: 'dk',
    birimEtiketi: 'dk',
    onerilenPeriyot: 'gunluk',
    onerilenYon: 'en_cok',
    yalnizcaTik: false,
    kaynakOnceligi: [],
    oturumKurali: { kategori: 'sosyal', pencere: 'tam_gun' },
    otomatikAsama: 'm2_oturum',
  },
  {
    metrik: 'instagram_dk',
    etiket: 'Instagram süresi',
    birim: 'dk',
    birimEtiketi: 'dk',
    onerilenPeriyot: 'gunluk',
    onerilenYon: 'en_cok',
    yalnizcaTik: false,
    kaynakOnceligi: [],
    oturumKurali: { kanonikUygulama: 'instagram.com', pencere: 'tam_gun' },
    otomatikAsama: 'm2_oturum',
  },
  {
    metrik: 'x_dk',
    etiket: 'X (Twitter) süresi',
    birim: 'dk',
    birimEtiketi: 'dk',
    onerilenPeriyot: 'gunluk',
    onerilenYon: 'en_cok',
    yalnizcaTik: false,
    kaynakOnceligi: [],
    oturumKurali: { kanonikUygulama: 'x.com', pencere: 'tam_gun' },
    otomatikAsama: 'm2_oturum',
  },
  {
    metrik: 'tiktok_dk',
    etiket: 'TikTok süresi',
    birim: 'dk',
    birimEtiketi: 'dk',
    onerilenPeriyot: 'gunluk',
    onerilenYon: 'en_cok',
    yalnizcaTik: false,
    kaynakOnceligi: [],
    oturumKurali: { kanonikUygulama: 'tiktok.com', pencere: 'tam_gun' },
    otomatikAsama: 'm2_oturum',
  },
  {
    metrik: 'youtube_dk',
    etiket: 'YouTube süresi',
    birim: 'dk',
    birimEtiketi: 'dk',
    onerilenPeriyot: 'gunluk',
    onerilenYon: 'en_cok',
    yalnizcaTik: false,
    kaynakOnceligi: [],
    oturumKurali: { kanonikUygulama: 'youtube.com', pencere: 'tam_gun' },
    otomatikAsama: 'm2_oturum',
  },
  {
    metrik: 'sosyal_gece_dk',
    etiket: 'Gece sosyal medya (23:00+)',
    birim: 'dk',
    birimEtiketi: 'dk',
    onerilenPeriyot: 'gunluk',
    onerilenYon: 'en_cok',
    yalnizcaTik: false,
    kaynakOnceligi: [],
    oturumKurali: { kategori: 'sosyal', pencere: 'gece' },
    otomatikAsama: 'm2_oturum',
  },
  {
    metrik: 'antrenman_sayisi',
    etiket: 'Antrenman sayısı',
    birim: 'adet',
    birimEtiketi: 'adet',
    onerilenPeriyot: 'haftalik',
    onerilenYon: 'en_az',
    yalnizcaTik: false,
    kaynakOnceligi: ['hevy'],
    otomatikAsama: 'm3_api',
  },
  {
    metrik: 'manuel',
    etiket: 'Manuel hedef',
    birim: 'evet',
    birimEtiketi: 'tik',
    onerilenPeriyot: 'gunluk',
    onerilenYon: 'en_az',
    yalnizcaTik: true,
    kaynakOnceligi: [],
    otomatikAsama: 'm1_manuel',
  },
])

const METRIK_HARITASI = new Map<string, MetrikTanimi>(
  METRIK_KAYITLARI.map((tanim) => [tanim.metrik, tanim]),
)

/** Özel tanımlı hedef anahtarları için eşdeğer oturum kuralları (`sosyal_medya_dk` takma adı dahil). */
const EK_OTURUM_KURALLARI: Readonly<Record<string, OturumMetrikKurali>> = Object.freeze({
  sosyal_medya_dk: { kategori: 'sosyal', pencere: 'tam_gun' },
  reddit_dk: { kanonikUygulama: 'reddit.com', pencere: 'tam_gun' },
  twitch_dk: { kanonikUygulama: 'twitch.tv', pencere: 'tam_gun' },
})

/** Kayıtlı bir metriğin tanımını döndürür; bilinmeyen özel metriklerde `undefined` döner. */
export function metrikBilgisi(metrik: string): MetrikTanimi | undefined {
  return METRIK_HARITASI.get(metrik)
}

/** Verilen metriğin oturum aralık birleşiminden hesaplanma kuralını döndürür; yoksa `undefined`. */
export function oturumMetrikKurali(metrik: string): OturumMetrikKurali | undefined {
  return METRIK_HARITASI.get(metrik)?.oturumKurali ?? EK_OTURUM_KURALLARI[metrik]
}

/** Kayıtlı olmayan özel metrikler için varsayılan birim etiketi. */
export function metrikBirimEtiketi(metrik: string): string {
  const kayitli = METRIK_HARITASI.get(metrik)
  if (kayitli) return kayitli.birimEtiketi
  if (EK_OTURUM_KURALLARI[metrik] !== undefined) return 'dk'
  return 'birim'
}

export interface BaslangicHedefSablonu {
  anahtar: string
  baslik: string
  metrik: string
  periyot: Periyot
  yon: Yon
  tamEsik: number
  bronzEsik: number | null
  sira: number
  /**
   * Paneldeki şablon seçicisinde M1 için varsayılan işaretli gelip gelmeyeceği.
   * K3 gereği `en_cok` sosyal medya hedefleri tüm otomatik kaynaklar (M2+M5) tamamlanana dek varsayılan seçili değildir.
   */
  m1VarsayilanSecili: boolean
}

/** CLAUDE.md §11 başlangıç hedefleri (veritabanına pasif yazılmaz, panelde seçilebilir şablon olarak sunulur). */
export const BASLANGIC_HEDEF_SABLONLARI: readonly BaslangicHedefSablonu[] = Object.freeze([
  {
    anahtar: 'adim_10k',
    baslik: '10.000 adım',
    metrik: 'adim',
    periyot: 'gunluk',
    yon: 'en_az',
    tamEsik: 10000,
    bronzEsik: 5000,
    sira: 10,
    m1VarsayilanSecili: true,
  },
  {
    anahtar: 'antrenman_4',
    baslik: 'Haftada 4 antrenman',
    metrik: 'antrenman_sayisi',
    periyot: 'haftalik',
    yon: 'en_az',
    tamEsik: 4,
    bronzEsik: 3,
    sira: 20,
    m1VarsayilanSecili: true,
  },
  {
    anahtar: 'ders_210',
    baslik: '3,5 saat ders',
    metrik: 'ders_dk',
    periyot: 'gunluk',
    yon: 'en_az',
    tamEsik: 210,
    bronzEsik: 30,
    sira: 30,
    m1VarsayilanSecili: true,
  },
  {
    anahtar: 'satranc_30',
    baslik: '30 dk satranç',
    metrik: 'satranc_dk',
    periyot: 'gunluk',
    yon: 'en_az',
    tamEsik: 30,
    bronzEsik: 10,
    sira: 40,
    m1VarsayilanSecili: true,
  },
  {
    anahtar: 'sosyal_60',
    baslik: 'Sosyal medya en çok 60 dk',
    metrik: 'sosyal_dk',
    periyot: 'gunluk',
    yon: 'en_cok',
    tamEsik: 60,
    bronzEsik: 90,
    sira: 50,
    m1VarsayilanSecili: false,
  },
  {
    anahtar: 'sosyal_gece_0',
    baslik: '23:00 sonrası sosyal medya 0 dk',
    metrik: 'sosyal_gece_dk',
    periyot: 'gunluk',
    yon: 'en_cok',
    tamEsik: 0,
    bronzEsik: 10,
    sira: 60,
    m1VarsayilanSecili: false,
  },
])
