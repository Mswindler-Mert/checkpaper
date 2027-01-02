import {
  ayarlariDogrula,
  esikleriDogrula,
  gorevDogrula,
  type Ayarlar,
  type Ders,
  type DersDegisikligi,
  type GorevGirdisi,
  type GunAnahtari,
  type KonuDurumu,
  type KonuYazimi,
  type Periyot,
  type Yon,
} from '@checkpaper/core'

import { chessComKullaniciDogrula, type EntegrasyonAyarlari } from './donustur.ts'
import { istemciAl } from './sorgular.ts'

async function oturumKullaniciIdAl(): Promise<string> {
  const { data, error } = await istemciAl().auth.getSession()
  if (error) throw error
  const id = data.session?.user.id
  if (!id) throw new Error('Aktif kullanıcı oturumu bulunamadı.')
  return id
}

export async function ayarlariKaydet(ayarlar: Ayarlar): Promise<void> {
  const dogrulamaHatasi = ayarlariDogrula(ayarlar)
  if (dogrulamaHatasi) throw new Error(dogrulamaHatasi)

  const userId = await oturumKullaniciIdAl()
  const { error } = await istemciAl()
    .from('ayarlar')
    .upsert(
      {
        user_id: userId,
        gun_baslangici: ayarlar.gunBaslangici,
        uyanik_baslangic: ayarlar.uyanikBaslangic,
        uyanik_bitis: ayarlar.uyanikBitis,
        gece_baslangici: ayarlar.geceBaslangici,
        saat_dilimi: ayarlar.saatDilimi,
        // Sütun canlıda yoksa (bkz. `ayarlarSatiriniDonustur`) alan hiç gönderilmez; kayıt bozulmaz.
        ...(ayarlar.geceTasmasiBaslangic === undefined
          ? {}
          : { gece_tasmasi_baslangic: ayarlar.geceTasmasiBaslangic }),
      },
      { onConflict: 'user_id' },
    )
  if (error) throw error
}

/**
 * Yalnızca entegrasyon alanlarını yazar: upsert yükünde başka sütun olmadığından mevcut gün/saat
 * ayarlarına dokunulmaz (satır yoksa diğer sütunlar varsayılanla oluşur).
 */
export async function entegrasyonAyarlariniKaydet(ayarlar: EntegrasyonAyarlari): Promise<void> {
  const hata = chessComKullaniciDogrula(ayarlar.chessComKullanici)
  if (hata) throw new Error(hata)

  const userId = await oturumKullaniciIdAl()
  const kullanici = ayarlar.chessComKullanici.trim()
  const { error } = await istemciAl()
    .from('ayarlar')
    .upsert(
      {
        user_id: userId,
        chess_com_kullanici: kullanici === '' ? null : kullanici,
        hevy_etkin: ayarlar.hevyEtkin,
      },
      { onConflict: 'user_id' },
    )
  if (error) throw error
}

export interface YeniHedefGirdisi {
  baslik: string
  metrik: string
  periyot: Periyot
  yon: Yon
  tamEsik: number
  bronzEsik: number | null
  aktifGunler: readonly number[]
  gecerliBaslangic: GunAnahtari
  sira: number
  arkaplandaGoster: boolean
}

export async function hedefOlustur(girdi: YeniHedefGirdisi): Promise<string> {
  const esikHatasi = esikleriDogrula(girdi.yon, girdi.tamEsik, girdi.bronzEsik)
  if (esikHatasi) throw new Error(esikHatasi)

  const { data, error } = await istemciAl().rpc('hedef_olustur', {
    p_baslik: girdi.baslik.trim(),
    p_metrik: girdi.metrik,
    p_periyot: girdi.periyot,
    p_yon: girdi.yon,
    p_tam_esik: girdi.tamEsik,
    p_bronz_esik: girdi.bronzEsik,
    p_aktif_gunler: [...girdi.aktifGunler],
    p_gecerli_baslangic: girdi.gecerliBaslangic,
    p_sira: girdi.sira,
    p_arkaplanda_goster: girdi.arkaplandaGoster,
  })

  if (error) throw error
  return data
}

export interface HedefGuncellemeAlanlari {
  baslik?: string
  sira?: number
  arkaplandaGoster?: boolean
  bitisTarihi?: GunAnahtari | null
}

/** Yalnızca izinli kimlik dışı sütunları (`baslik, sira, arkaplanda_goster, bitis_tarihi`) günceller (K5). */
export async function hedefGuncelle(
  hedefId: string,
  alanlar: HedefGuncellemeAlanlari,
): Promise<void> {
  const guncelleme: {
    baslik?: string
    sira?: number
    arkaplanda_goster?: boolean
    bitis_tarihi?: string | null
  } = {}

  if (alanlar.baslik !== undefined) guncelleme.baslik = alanlar.baslik.trim()
  if (alanlar.sira !== undefined) guncelleme.sira = alanlar.sira
  if (alanlar.arkaplandaGoster !== undefined) {
    guncelleme.arkaplanda_goster = alanlar.arkaplandaGoster
  }
  if (alanlar.bitisTarihi !== undefined) guncelleme.bitis_tarihi = alanlar.bitisTarihi

  const { error } = await istemciAl().from('goals').update(guncelleme).eq('id', hedefId)
  if (error) throw error
}

export interface HedefSurumKayitGirdisi {
  hedefId: string
  yon: Yon
  gecerliBaslangic: GunAnahtari
  tamEsik: number
  bronzEsik: number | null
  aktifGunler: readonly number[]
}

/**
 * Bugünden geçerli olmak üzere yeni eşik sürümü açar; aynı gün ikinci değişiklikte aynı satırı günceller (K2).
 */
export async function hedefSurumuKaydet(girdi: HedefSurumKayitGirdisi): Promise<void> {
  const esikHatasi = esikleriDogrula(girdi.yon, girdi.tamEsik, girdi.bronzEsik)
  if (esikHatasi) throw new Error(esikHatasi)

  const { error } = await istemciAl()
    .from('goal_versions')
    .upsert(
      {
        goal_id: girdi.hedefId,
        gecerli_baslangic: girdi.gecerliBaslangic,
        tam_esik: girdi.tamEsik,
        bronz_esik: girdi.bronzEsik,
        aktif_gunler: [...girdi.aktifGunler],
      },
      { onConflict: 'goal_id,gecerli_baslangic' },
    )
  if (error) throw error
}

/** Yeni sıralamadaki hedeflere 10'ar aralıklı sıra numarası atar (yalnızca değişen satırları günceller). */
export async function hedefleriYenidenSirala(
  yeniSiraliHedefler: readonly { id: string; sira: number }[],
): Promise<void> {
  for (let i = 0; i < yeniSiraliHedefler.length; i += 1) {
    const hedef = yeniSiraliHedefler[i]
    const beklenenSira = (i + 1) * 10
    if (hedef && hedef.sira !== beklenenSira) {
      await hedefGuncelle(hedef.id, { sira: beklenenSira })
    }
  }
}

export async function hedefKaliciSil(hedefId: string): Promise<void> {
  const { error } = await istemciAl().from('goals').delete().eq('id', hedefId)
  if (error) throw error
}

export interface ManuelIsaretGirdisi {
  hedefId: string
  tarih: GunAnahtari
  deger: number
  not?: string
}

export async function manuelIsaretKaydet(girdi: ManuelIsaretGirdisi): Promise<void> {
  if (!Number.isFinite(girdi.deger) || girdi.deger < 0) {
    throw new Error('Değer sıfır veya pozitif bir sayı olmalıdır.')
  }
  const { error } = await istemciAl()
    .from('manual_marks')
    .upsert(
      {
        goal_id: girdi.hedefId,
        tarih: girdi.tarih,
        deger: girdi.deger,
        not: (girdi.not ?? '').trim(),
      },
      { onConflict: 'goal_id,tarih' },
    )
  if (error) throw error
}

export async function manuelIsaretSil(girdi: {
  hedefId: string
  tarih: GunAnahtari
}): Promise<void> {
  const { error } = await istemciAl()
    .from('manual_marks')
    .delete()
    .eq('goal_id', girdi.hedefId)
    .eq('tarih', girdi.tarih)
  if (error) throw error
}

export type CihazTuru = 'lively' | 'android' | 'heatmap'

export async function cihazOlustur(girdi: {
  ad: string
  tur: CihazTuru
}): Promise<{ cihazId: string; anahtar: string | null }> {
  const { data, error } = await istemciAl().rpc('cihaz_olustur', {
    p_ad: girdi.ad.trim(),
    p_tur: girdi.tur,
  })
  if (error) throw error
  const ilk = data[0]
  if (!ilk) throw new Error('Cihaz oluşturulamadı.')
  return { cihazId: ilk.cihaz_id, anahtar: ilk.anahtar }
}

export async function cihazIptalEt(cihazId: string): Promise<void> {
  const { error } = await istemciAl()
    .from('devices')
    .update({ iptal_edildi: new Date().toISOString() })
    .eq('id', cihazId)
  if (error) throw error
}

function gorevSatirinaCevir(girdi: GorevGirdisi) {
  const hata = gorevDogrula(girdi)
  if (hata) throw new Error(hata)
  return {
    baslik: girdi.baslik.trim(),
    is_adi: girdi.isAdi.trim(),
    aciklama: girdi.aciklama.trim(),
    gun: girdi.gun,
    hafta: girdi.hafta,
    son_tarih: girdi.sonTarihMs === null ? null : new Date(girdi.sonTarihMs).toISOString(),
    tahmini_dk: girdi.tahminiDk,
    zorluk: girdi.zorluk,
    tekrar: girdi.tekrar,
  }
}

export async function gorevOlustur(girdi: GorevGirdisi): Promise<void> {
  const { error } = await istemciAl().from('gorevler').insert(gorevSatirinaCevir(girdi))
  if (error) throw error
}

export async function gorevGuncelle(id: string, girdi: GorevGirdisi): Promise<void> {
  const { error } = await istemciAl()
    .from('gorevler')
    .update(gorevSatirinaCevir(girdi))
    .eq('id', id)
  if (error) throw error
}

export async function gorevYapildiIsaretle(id: string, yapildi: boolean): Promise<void> {
  const { error } = await istemciAl()
    .from('gorevler')
    .update({ yapildi: yapildi ? new Date().toISOString() : null })
    .eq('id', id)
  if (error) throw error
}

export async function gorevSil(id: string): Promise<void> {
  const { error } = await istemciAl().from('gorevler').delete().eq('id', id)
  if (error) throw error
}

export type DersGirdisi = Omit<Ders, 'id' | 'konular'>

/** `id` verilirse dersi günceller, verilmezse yeni ders açar; dersin kimliğini döndürür. */
export async function dersKaydet(id: string | null, ders: DersGirdisi): Promise<string> {
  const satir = {
    kod: ders.kod,
    ad: ders.ad.trim(),
    tur: ders.tur,
    tarih: ders.tarihMs === null ? null : new Date(ders.tarihMs).toISOString(),
    kapsam_belli: ders.kapsamBelli,
  }
  const tablo = istemciAl().from('dersler')
  const { data, error } = await (
    id === null ? tablo.insert(satir) : tablo.update(satir).eq('id', id)
  )
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

export async function dersSil(id: string): Promise<void> {
  const { error } = await istemciAl().from('dersler').delete().eq('id', id)
  if (error) throw error
}

/** Konuları koda göre ekler ya da günceller; aynı liste ikinci kez gelince kayıt çoğalmaz. */
export async function konulariKaydet(
  dersId: string,
  konular: readonly KonuYazimi[],
): Promise<void> {
  if (konular.length === 0) return
  const { error } = await istemciAl()
    .from('ders_konulari')
    .upsert(
      konular.map((k) => ({
        ders_id: dersId,
        kod: k.kod,
        ad: k.ad.trim(),
        sira: k.sira,
        tahmini_dk: k.tahminiDk,
        durum: k.durum,
        zayif: k.zayif,
      })),
      { onConflict: 'ders_id,kod' },
    )
  if (error) throw error
}

export async function konuDurumuKaydet(id: string, durum: KonuDurumu): Promise<void> {
  const { error } = await istemciAl().from('ders_konulari').update({ durum }).eq('id', id)
  if (error) throw error
}

export async function konuSil(id: string): Promise<void> {
  const { error } = await istemciAl().from('ders_konulari').delete().eq('id', id)
  if (error) throw error
}

/**
 * Rapor farklarını sırayla yazar. Yarıda kalırsa aynı rapor yeniden uygulanabilir: yazılmış kısım
 * bir daha fark olarak çıkmaz.
 */
export async function raporuUygula(degisiklikler: readonly DersDegisikligi[]): Promise<void> {
  for (const d of degisiklikler) {
    const id =
      d.mevcut !== null && !d.dersDegisti
        ? d.mevcut.id
        : await dersKaydet(d.mevcut?.id ?? null, d.ders)
    await konulariKaydet(
      id,
      d.konular.map((k) => k.konu),
    )
  }
}

export async function dersKapasitesiniKaydet(dakika: number): Promise<void> {
  const userId = await oturumKullaniciIdAl()
  const { error } = await istemciAl()
    .from('ayarlar')
    .upsert({ user_id: userId, ders_kapasite_dk: dakika }, { onConflict: 'user_id' })
  if (error) throw error
}
