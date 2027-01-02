import type {
  AyarlarSatiri,
  DersKonuSatiri,
  DersSatiri,
  GorevSatiri,
  GunlukMetrikSatiri,
  HedefSatiri,
  HedefSurumuSatiri,
  ManuelIsaretSatiri,
} from './donustur.ts'
import type { Database } from './sema.ts'

type OturumTamSatiri = Database['checkpaper']['Tables']['sessions']['Row']

/** Dosya biçimi değişince (alan silme, yeniden adlandırma) artırılır; geri yükleyen kod buna bakar. */
export const YEDEK_SURUMU = 1

// Dosyaya yalnızca bu alanlar girer: tabloya sonradan eklenen bir sütun kendiliğinden sızmaz.
// `user_id` yazılmaz. Oturumdaki `cihaz_id` yalnızca hangi oturumların aynı cihazdan geldiğini gösterir;
// cihazın adı, anahtar ön eki ve özeti dosyada yoktur.
const AYAR_ALANLARI = [
  'gun_baslangici',
  'uyanik_baslangic',
  'uyanik_bitis',
  'gece_baslangici',
  'gece_tasmasi_baslangic',
  'ders_kapasite_dk',
  'saat_dilimi',
  'chess_com_kullanici',
  'hevy_etkin',
] as const satisfies readonly (keyof AyarlarSatiri)[]

const HEDEF_ALANLARI = [
  'id',
  'baslik',
  'metrik',
  'periyot',
  'yon',
  'sira',
  'arkaplanda_goster',
  'bitis_tarihi',
  'olusturuldu',
] as const satisfies readonly (keyof HedefSatiri)[]

const SURUM_ALANLARI = [
  'id',
  'goal_id',
  'gecerli_baslangic',
  'tam_esik',
  'bronz_esik',
  'aktif_gunler',
] as const satisfies readonly (keyof HedefSurumuSatiri)[]

const GOREV_ALANLARI = [
  'id',
  'baslik',
  'is_adi',
  'aciklama',
  'gun',
  'hafta',
  'son_tarih',
  'tahmini_dk',
  'zorluk',
  'tekrar',
  'yapildi',
  'olusturuldu',
] as const satisfies readonly (keyof GorevSatiri)[]

const DERS_ALANLARI = [
  'id',
  'kod',
  'ad',
  'tur',
  'tarih',
  'kapsam_belli',
  'olusturuldu',
] as const satisfies readonly (keyof DersSatiri)[]

const DERS_KONU_ALANLARI = [
  'id',
  'ders_id',
  'kod',
  'ad',
  'sira',
  'tahmini_dk',
  'durum',
  'zayif',
  'olusturuldu',
] as const satisfies readonly (keyof DersKonuSatiri)[]

const ISARET_ALANLARI = [
  'id',
  'goal_id',
  'tarih',
  'deger',
  'not',
] as const satisfies readonly (keyof ManuelIsaretSatiri)[]

const METRIK_ALANLARI = [
  'tarih',
  'metrik',
  'kaynak',
  'deger',
] as const satisfies readonly (keyof GunlukMetrikSatiri)[]

const OTURUM_ALANLARI = [
  'cihaz_id',
  'kaynak_oturum_id',
  'kategori',
  'uygulama',
  'baslangic',
  'bitis',
] as const satisfies readonly (keyof OturumTamSatiri)[]

export type YedekOturumSatiri = Pick<OturumTamSatiri, (typeof OTURUM_ALANLARI)[number]>

/** Veritabanından okunan ham satırlar. */
export interface YedekVerisi {
  ayarlar: AyarlarSatiri | null
  hedefler: readonly HedefSatiri[]
  hedefSurumleri: readonly HedefSurumuSatiri[]
  gorevler: readonly GorevSatiri[]
  isaretler: readonly ManuelIsaretSatiri[]
  gunlukMetrikler: readonly GunlukMetrikSatiri[]
  oturumlar: readonly YedekOturumSatiri[]
  dersler: readonly DersSatiri[]
  dersKonulari: readonly DersKonuSatiri[]
}

function sec<T extends object, K extends keyof T>(satir: T, alanlar: readonly K[]): Pick<T, K> {
  return Object.fromEntries(alanlar.map((alan) => [alan, satir[alan]])) as Pick<T, K>
}

/** Ham satırlardan sürüm numaralı yedek nesnesini kurar (saf fonksiyon). */
export function yedekOlustur(veri: YedekVerisi, simdi: Date) {
  return {
    bicim: 'checkpaper-yedek',
    surum: YEDEK_SURUMU,
    olusturuldu: simdi.toISOString(),
    ayarlar: veri.ayarlar && sec(veri.ayarlar, AYAR_ALANLARI),
    hedefler: veri.hedefler.map((satir) => sec(satir, HEDEF_ALANLARI)),
    hedef_surumleri: veri.hedefSurumleri.map((satir) => sec(satir, SURUM_ALANLARI)),
    gorevler: veri.gorevler.map((satir) => ({
      ...sec(satir, GOREV_ALANLARI),
      tekrar: satir.tekrar ?? null,
    })),
    isaretler: veri.isaretler.map((satir) => sec(satir, ISARET_ALANLARI)),
    gunluk_metrikler: veri.gunlukMetrikler.map((satir) => sec(satir, METRIK_ALANLARI)),
    oturumlar: veri.oturumlar.map((satir) => sec(satir, OTURUM_ALANLARI)),
    dersler: veri.dersler.map((satir) => sec(satir, DERS_ALANLARI)),
    ders_konulari: veri.dersKonulari.map((satir) => sec(satir, DERS_KONU_ALANLARI)),
  }
}

export type Yedek = ReturnType<typeof yedekOlustur>

/** İndirme sonrası kısa özet: "7 hedef, 12 görev, 9 ders, 120 işaret, 90 günlük metrik, 2.233 oturum". */
export function yedekOzeti(yedek: Yedek): string {
  const sayi = (n: number) => n.toLocaleString('tr-TR')
  return [
    `${sayi(yedek.hedefler.length)} hedef`,
    `${sayi(yedek.gorevler.length)} görev`,
    `${sayi(yedek.dersler.length)} ders`,
    `${sayi(yedek.isaretler.length)} işaret`,
    `${sayi(yedek.gunluk_metrikler.length)} günlük metrik`,
    `${sayi(yedek.oturumlar.length)} oturum`,
  ].join(', ')
}

export interface Sayfa<T> {
  data: T[] | null
  count: number | null
  error: unknown
}

/**
 * Bir tablonun tüm satırlarını sayfa sayfa okur. Sunucunun bildirdiği toplam sayıya ulaşılamazsa hata verir:
 * sunucu sayfayı istenenden kısa kesse bile (`max_rows`) yedek sessizce eksik kalmaz.
 */
export async function tumSayfalariGetir<T>(
  sayfaGetir: (ilk: number, son: number) => PromiseLike<Sayfa<T>>,
  sayfaBoyutu: number,
): Promise<T[]> {
  const satirlar: T[] = []
  for (;;) {
    const { data, count, error } = await sayfaGetir(
      satirlar.length,
      satirlar.length + sayfaBoyutu - 1,
    )
    if (error) throw error
    if (count === null) throw new Error('Yedek alınamadı: sunucu satır sayısını bildirmedi.')
    satirlar.push(...(data ?? []))
    if (satirlar.length >= count) return satirlar
    if (!data?.length) throw new Error('Yedek alınamadı: bazı satırlar okunamadı. Tekrar dene.')
  }
}
