// Uzantılı göreli import'lar bilinçli: aynı dosyalar Deno'da (Edge Functions) doğrudan çalışır.
export {
  VARSAYILAN_GUN_BASLANGICI,
  VARSAYILAN_SAAT_DILIMI,
  bugun,
  gecerliGunMu,
  gunAnahtari,
  gunAnahtariYap,
  gunAraligi,
  gunBaslangiciDakika,
  gunEkle,
  gunFarki,
  haftaAnahtari,
  haftaBaslangici,
  haftaSonu,
  isoHaftaGunu,
  sonrakiGunSiniri,
  type GunAnahtari,
} from './gun.ts'

export { ayarlariDogrula, bitisSaatiDakika, mantiksalGunDakikasi, saatDakika } from './saat.ts'

export {
  TUM_HAFTA_GUNLERI,
  VARSAYILAN_AYARLAR,
  type Ayarlar,
  type Girdi,
  type GunlukMetrik,
  type Halka,
  type Hedef,
  type HedefSurumu,
  type IsoHaftaGunu,
  type ManuelIsaret,
  type Periyot,
  type Sonuc,
  type Yon,
} from './tipler.ts'

export {
  BASLANGIC_HEDEF_SABLONLARI,
  METRIK_DESENI,
  METRIK_KAYITLARI,
  metrikBilgisi,
  metrikBirimEtiketi,
  type BaslangicHedefSablonu,
  type MetrikBirimi,
  type MetrikTanimi,
  type OtomatikKaynakAsamasi,
} from './metrikler.ts'

export { gecerliSurum, hedefAktifMi, ilkGecerliBaslangic } from './surum.ts'

export {
  dizinAl,
  dizinOlustur,
  girdiDiziniMi,
  gunDegerCozumu,
  gunDegeri,
  haftaDegerCozumu,
  haftaDegeri,
  oncelikliMetrikDegeri,
  type GirdiDizini,
  type GunDegerCozumu,
  type HaftaDegerCozumu,
} from './deger.ts'

export { esikDegerlendir, esikleriDogrula } from './degerlendirme.ts'

export { gunHalkasi, type HamHalka } from './halka.ts'

export {
  EN_COK_KALKAN_HAKKI,
  KALKAN_KAZANMA_TAM_SAYISI,
  zincirHesapla,
  type ZincirSonucu,
} from './zincir.ts'

export { kilometreTasi, type KilometreTasi, type KilometreUnvani } from './kilometre.ts'

export {
  haftaHalkasi,
  haftalikDegerlendirmeGunu,
  haftalikGecerliSurum,
  haftaZinciriHesapla,
  type HaftaZinciriSonucu,
} from './hafta.ts'

export { durumOzeti, gunlukKartlariHesapla, type DurumOzeti, type Kart } from './ozet.ts'
