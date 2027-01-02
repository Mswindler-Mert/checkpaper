import {
  gunAnahtariYap,
  VARSAYILAN_AYARLAR,
  type Ayarlar,
  type Ders,
  type DersKonusu,
  type Gorev,
  type GorevTekrari,
  type GorevZorlugu,
  type GunAnahtari,
  type GunlukMetrik,
  type Hedef,
  type HedefSurumu,
  type ManuelIsaret,
  type Oturum,
  type OturumKategorisi,
  type Periyot,
  type Yon,
} from '@checkpaper/core'

import type { Database } from './sema.ts'

type Tablolar = Database['checkpaper']['Tables']
export type AyarlarSatiri = Tablolar['ayarlar']['Row']
export type HedefSatiri = Tablolar['goals']['Row']
export type GorevSatiri = Tablolar['gorevler']['Row']
export type DersSatiri = Tablolar['dersler']['Row']
export type DersKonuSatiri = Tablolar['ders_konulari']['Row']
export type HedefSurumuSatiri = Tablolar['goal_versions']['Row']
export type ManuelIsaretSatiri = Tablolar['manual_marks']['Row']
export type GunlukMetrikSatiri = Tablolar['daily_metrics']['Row']
export type OturumSatiri = Pick<
  Tablolar['sessions']['Row'],
  'kategori' | 'uygulama' | 'baslangic' | 'bitis'
>
export type CihazSatiri = Omit<Tablolar['devices']['Row'], 'anahtar_hash'>

/** PostgreSQL `HH:MM:SS` (`24:00:00` dahil) zaman metnini `HH:MM` biçimine indirger. */
export function saatMetniNormallestir(dbSaat: string): string {
  const temiz = dbSaat.trim()
  if (temiz.startsWith('24:00')) return '24:00'
  const parcalar = temiz.split(':')
  if (parcalar.length >= 2 && parcalar[0] !== undefined && parcalar[1] !== undefined) {
    return `${parcalar[0].padStart(2, '0')}:${parcalar[1].padStart(2, '0')}`
  }
  return temiz
}

/** Türkçe virgüllü ("3,5") veya noktalı ("3.5") ondalık sayıyı ayrıştırır; geçersizse `null` döner. */
export function ondalikSayiCoz(metin: string): number | null {
  const temiz = metin.trim().replace(/\s+/g, '').replace(',', '.')
  if (temiz === '') return null
  const sayi = Number(temiz)
  if (!Number.isFinite(sayi)) return null
  return sayi
}

/**
 * `undefined` = sütun yanıtta hiç yok (migration henüz canlıda değil): ayar gizlenir ve kayıtta
 * gönderilmez. `null` = sütun var, kural kapalı.
 */
function geceTasmasiniCevir(deger: string | null | undefined): GunAnahtari | null | undefined {
  return typeof deger === 'string' ? gunAnahtariYap(deger) : deger
}

export function ayarlarSatiriniDonustur(satir: AyarlarSatiri | null): Ayarlar {
  if (!satir) return { ...VARSAYILAN_AYARLAR }
  return {
    gunBaslangici: saatMetniNormallestir(satir.gun_baslangici),
    uyanikBaslangic: saatMetniNormallestir(satir.uyanik_baslangic),
    uyanikBitis: saatMetniNormallestir(satir.uyanik_bitis),
    geceBaslangici: saatMetniNormallestir(satir.gece_baslangici),
    saatDilimi: satir.saat_dilimi,
    geceTasmasiBaslangic: geceTasmasiniCevir(satir.gece_tasmasi_baslangic),
  }
}

/** Çekici entegrasyonları (Chess.com / Hevy) için ayarlar satırı alanları; çekirdek `Ayarlar`'dan ayrıdır. */
export interface EntegrasyonAyarlari {
  chessComKullanici: string
  hevyEtkin: boolean
}

export const VARSAYILAN_ENTEGRASYON: Readonly<EntegrasyonAyarlari> = Object.freeze({
  chessComKullanici: '',
  hevyEtkin: false,
})

export function entegrasyonSatiriniDonustur(
  satir: Pick<AyarlarSatiri, 'chess_com_kullanici' | 'hevy_etkin'> | null,
): EntegrasyonAyarlari {
  if (!satir) return { ...VARSAYILAN_ENTEGRASYON }
  return {
    chessComKullanici: satir.chess_com_kullanici ?? '',
    hevyEtkin: satir.hevy_etkin,
  }
}

/** Chess.com kullanıcı adı: boş (kapalı) veya 3-25 karakter harf, rakam, `_`, `-`. Geçerliyse `null` döner. */
export function chessComKullaniciDogrula(metin: string): string | null {
  const temiz = metin.trim()
  if (temiz === '') return null
  if (!/^[A-Za-z0-9_-]{3,25}$/.test(temiz)) {
    return 'Chess.com kullanıcı adı 3-25 karakter olmalı ve yalnızca harf, rakam, "_" ve "-" içermeli.'
  }
  return null
}

function periyotDogrula(deger: string): Periyot {
  if (deger === 'gunluk' || deger === 'haftalik') return deger
  throw new RangeError(`Geçersiz hedef periyodu: "${deger}"`)
}

function yonDogrula(deger: string): Yon {
  if (deger === 'en_az' || deger === 'en_cok') return deger
  throw new RangeError(`Geçersiz hedef yönü: "${deger}"`)
}

export function hedefSatiriniDonustur(satir: HedefSatiri): Hedef {
  return {
    id: satir.id,
    baslik: satir.baslik,
    metrik: satir.metrik,
    periyot: periyotDogrula(satir.periyot),
    yon: yonDogrula(satir.yon),
    sira: satir.sira,
    arkaplandaGoster: satir.arkaplanda_goster,
    bitisTarihi: satir.bitis_tarihi ? gunAnahtariYap(satir.bitis_tarihi) : null,
  }
}

export function surumSatiriniDonustur(satir: HedefSurumuSatiri): HedefSurumu {
  return {
    hedefId: satir.goal_id,
    gecerliBaslangic: gunAnahtariYap(satir.gecerli_baslangic),
    tamEsik: Number(satir.tam_esik),
    bronzEsik: satir.bronz_esik === null ? null : Number(satir.bronz_esik),
    aktifGunler: satir.aktif_gunler,
  }
}

export function isaretSatiriniDonustur(satir: ManuelIsaretSatiri): ManuelIsaret {
  return {
    hedefId: satir.goal_id,
    tarih: gunAnahtariYap(satir.tarih),
    deger: Number(satir.deger),
    not: satir.not,
  }
}

export function metrikSatiriniDonustur(satir: GunlukMetrikSatiri): GunlukMetrik {
  return {
    tarih: gunAnahtariYap(satir.tarih),
    metrik: satir.metrik,
    kaynak: satir.kaynak,
    deger: Number(satir.deger),
  }
}

function oturumKategorisiDogrula(deger: string): OturumKategorisi {
  if (deger === 'ders' || deger === 'satranc' || deger === 'sosyal' || deger === 'diger') {
    return deger
  }
  throw new RangeError(`Geçersiz oturum kategorisi: "${deger}"`)
}

export function oturumSatiriniDonustur(satir: OturumSatiri): Oturum {
  const baslangicMs = Date.parse(satir.baslangic)
  const bitisMs = Date.parse(satir.bitis)
  if (Number.isNaN(baslangicMs) || Number.isNaN(bitisMs) || bitisMs < baslangicMs) {
    throw new RangeError('Geçersiz oturum zaman aralığı')
  }
  return {
    kategori: oturumKategorisiDogrula(satir.kategori),
    uygulama: satir.uygulama,
    baslangicMs,
    bitisMs,
  }
}

function zorlukDogrula(deger: string | null): GorevZorlugu | null {
  if (deger === null) return null
  if (deger === 'kolay' || deger === 'orta' || deger === 'zor') return deger
  throw new RangeError(`Geçersiz görev zorluğu: "${deger}"`)
}

function tekrarDogrula(deger: string | null | undefined): GorevTekrari | null {
  if (deger === null || deger === undefined) return null
  if (deger === 'gunluk' || deger === 'haftalik') return deger
  throw new RangeError(`Geçersiz görev tekrarı: "${deger}"`)
}

function zamanCoz(deger: string, etiket: string): number {
  const ms = Date.parse(deger)
  if (Number.isNaN(ms)) {
    throw new RangeError(`Geçersiz ${etiket} zamanı: "${deger}"`)
  }
  return ms
}

export function gorevSatiriniDonustur(satir: GorevSatiri): Gorev {
  return {
    id: satir.id,
    baslik: satir.baslik,
    isAdi: satir.is_adi,
    aciklama: satir.aciklama,
    gun: satir.gun === null ? null : gunAnahtariYap(satir.gun),
    hafta: satir.hafta === null ? null : gunAnahtariYap(satir.hafta),
    sonTarihMs: satir.son_tarih === null ? null : zamanCoz(satir.son_tarih, 'son tarih'),
    tahminiDk: satir.tahmini_dk,
    zorluk: zorlukDogrula(satir.zorluk),
    tekrar: tekrarDogrula(satir.tekrar),
    yapildiMs: satir.yapildi === null ? null : zamanCoz(satir.yapildi, 'yapıldı'),
    olusturulduMs: zamanCoz(satir.olusturuldu, 'oluşturuldu'),
  }
}

function konuSatiriniDonustur(satir: DersKonuSatiri): DersKonusu {
  const { durum } = satir
  if (durum !== 'baslamadi' && durum !== 'anlatildi' && durum !== 'bitti') {
    throw new RangeError(`Geçersiz konu durumu: "${durum}"`)
  }
  return {
    id: satir.id,
    kod: satir.kod,
    ad: satir.ad,
    sira: satir.sira,
    tahminiDk: satir.tahmini_dk,
    durum,
    zayif: satir.zayif,
  }
}

export function dersSatiriniDonustur(satir: DersSatiri, konular: readonly DersKonuSatiri[]): Ders {
  if (satir.tur !== 'sinav' && satir.tur !== 'teslim') {
    throw new RangeError(`Geçersiz ders türü: "${satir.tur}"`)
  }
  return {
    id: satir.id,
    kod: satir.kod,
    ad: satir.ad,
    tur: satir.tur,
    tarihMs: satir.tarih === null ? null : zamanCoz(satir.tarih, 'sınav'),
    kapsamBelli: satir.kapsam_belli,
    konular: konular.map(konuSatiriniDonustur),
  }
}
