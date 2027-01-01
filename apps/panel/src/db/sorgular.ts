import {
  VARSAYILAN_DERS_KAPASITE_DK,
  type Ayarlar,
  type Ders,
  type Gorev,
  type GunlukMetrik,
  type Hedef,
  type HedefSurumu,
  type ManuelIsaret,
  type Oturum,
} from '@checkpaper/core'

import { supabase } from '../supabase.ts'
import {
  ayarlarSatiriniDonustur,
  dersSatiriniDonustur,
  entegrasyonSatiriniDonustur,
  type EntegrasyonAyarlari,
  gorevSatiriniDonustur,
  hedefSatiriniDonustur,
  isaretSatiriniDonustur,
  metrikSatiriniDonustur,
  oturumSatiriniDonustur,
  surumSatiriniDonustur,
  type CihazSatiri,
  type DersKonuSatiri,
  type HedefSatiri,
  type HedefSurumuSatiri,
} from './donustur.ts'
import { tumSayfalariGetir, type YedekVerisi } from './yedek.ts'

/** PostgREST varsayılan `max_rows = 1000` sınırına takılmamak için sayfa boyutu. */
const SAYFA_BOYUTU = 1000

export const SORGU_ANAHTARLARI = {
  ayarlar: ['ayarlar'] as const,
  entegrasyon: ['entegrasyon'] as const,
  hedefler: ['hedefler'] as const,
  gorevler: ['gorevler'] as const,
  dersler: ['dersler'] as const,
  dersKapasitesi: ['dersKapasitesi'] as const,
  isaretler: ['isaretler'] as const,
  metrikler: ['metrikler'] as const,
  oturumlar: (pencereBaslangicIso: string) => ['oturumlar', pencereBaslangicIso] as const,
  cihazlar: ['cihazlar'] as const,
}

export function istemciAl() {
  if (!supabase) {
    throw new Error('Supabase istemcisi yapılandırılmamış.')
  }
  return supabase
}

export async function ayarlariGetir(): Promise<Ayarlar> {
  const { data, error } = await istemciAl().from('ayarlar').select('*').maybeSingle()
  if (error) throw error
  return ayarlarSatiriniDonustur(data)
}

export async function entegrasyonAyarlariniGetir(): Promise<EntegrasyonAyarlari> {
  const { data, error } = await istemciAl()
    .from('ayarlar')
    .select('chess_com_kullanici, hevy_etkin')
    .maybeSingle()
  if (error) throw error
  return entegrasyonSatiriniDonustur(data)
}

export interface HedeflerVeSurumler {
  hedefler: Hedef[]
  surumler: HedefSurumu[]
}

type GomuluHedefSatiri = HedefSatiri & {
  goal_versions: HedefSurumuSatiri[] | null
}

export async function hedefleriVeSurumleriGetir(): Promise<HedeflerVeSurumler> {
  const { data, error } = await istemciAl()
    .from('goals')
    .select('*, goal_versions(*)')
    .order('sira', { ascending: true })
    .order('olusturuldu', { ascending: true })

  if (error) throw error

  const hedefler: Hedef[] = []
  const surumler: HedefSurumu[] = []

  for (const satir of (data ?? []) as GomuluHedefSatiri[]) {
    hedefler.push(hedefSatiriniDonustur(satir))
    for (const surumSatiri of satir.goal_versions ?? []) {
      surumler.push(surumSatiriniDonustur(surumSatiri))
    }
  }

  return { hedefler, surumler }
}

/**
 * Tüm manuel işaretleri 1000 satırlık sayfalar halinde eksiksiz çeker (`count: 'exact'` ile doğrular).
 */
export async function tumIsaretleriGetir(): Promise<ManuelIsaret[]> {
  const istemci = istemciAl()
  const sonuc: ManuelIsaret[] = []
  let baslangic = 0

  for (;;) {
    const { data, count, error } = await istemci
      .from('manual_marks')
      .select('*', { count: 'exact' })
      .order('tarih', { ascending: true })
      .order('id', { ascending: true })
      .range(baslangic, baslangic + SAYFA_BOYUTU - 1)

    if (error) throw error
    const sayfa = data ?? []
    for (const satir of sayfa) {
      sonuc.push(isaretSatiriniDonustur(satir))
    }

    if (sayfa.length < SAYFA_BOYUTU || (count !== null && sonuc.length >= count)) {
      break
    }
    baslangic += SAYFA_BOYUTU
  }

  return sonuc
}

/** Tüm günlük metrikleri 1000 satırlık sayfalar halinde eksiksiz çeker. */
export async function tumMetrikleriGetir(): Promise<GunlukMetrik[]> {
  const istemci = istemciAl()
  const sonuc: GunlukMetrik[] = []
  let baslangic = 0

  for (;;) {
    const { data, count, error } = await istemci
      .from('daily_metrics')
      .select('*', { count: 'exact' })
      .order('tarih', { ascending: true })
      .order('metrik', { ascending: true })
      .order('kaynak', { ascending: true })
      .range(baslangic, baslangic + SAYFA_BOYUTU - 1)

    if (error) throw error
    const sayfa = data ?? []
    for (const satir of sayfa) {
      sonuc.push(metrikSatiriniDonustur(satir))
    }

    if (sayfa.length < SAYFA_BOYUTU || (count !== null && sonuc.length >= count)) {
      break
    }
    baslangic += SAYFA_BOYUTU
  }

  return sonuc
}

/**
 * Verilen pencere başlangıcından sonra biten (`bitis > pencereBaslangicIso`, K6) tüm oturumları
 * 1000 satırlık sayfalar halinde yalnızca hesap için gereken 4 sütunla çeker.
 */
export async function tumOturumlariGetir(pencereBaslangicIso: string): Promise<Oturum[]> {
  const istemci = istemciAl()
  const sonuc: Oturum[] = []
  let baslangic = 0

  for (;;) {
    const { data, count, error } = await istemci
      .from('sessions')
      .select('kategori, uygulama, baslangic, bitis', { count: 'exact' })
      .gt('bitis', pencereBaslangicIso)
      .order('baslangic', { ascending: true })
      .order('id', { ascending: true })
      .range(baslangic, baslangic + SAYFA_BOYUTU - 1)

    if (error) throw error
    const sayfa = data ?? []
    for (const satir of sayfa) {
      sonuc.push(oturumSatiriniDonustur(satir))
    }

    if (sayfa.length < SAYFA_BOYUTU || (count !== null && sonuc.length >= count)) {
      break
    }
    baslangic += SAYFA_BOYUTU
  }

  return sonuc
}

/** Tüm görevleri 1000 satırlık sayfalar halinde eksiksiz çeker. */
export async function gorevleriGetir(): Promise<Gorev[]> {
  const istemci = istemciAl()
  const sayim = { count: 'exact' } as const
  const satirlar = await tumSayfalariGetir(
    (ilk, son) => istemci.from('gorevler').select('*', sayim).order('id').range(ilk, son),
    SAYFA_BOYUTU,
  )
  return satirlar.map(gorevSatiriniDonustur)
}

/** Bütün konu satırlarını sayfa sayfa okur (ders ekranı ve yedek aynı okumayı kullanır). */
function dersKonulariniGetir(): Promise<DersKonuSatiri[]> {
  const istemci = istemciAl()
  const sayim = { count: 'exact' } as const
  return tumSayfalariGetir(
    (ilk, son) => istemci.from('ders_konulari').select('*', sayim).order('id').range(ilk, son),
    SAYFA_BOYUTU,
  )
}

function dersSatirlariniGetir() {
  const istemci = istemciAl()
  const sayim = { count: 'exact' } as const
  return tumSayfalariGetir(
    (ilk, son) => istemci.from('dersler').select('*', sayim).order('id').range(ilk, son),
    SAYFA_BOYUTU,
  )
}

export async function dersleriGetir(): Promise<Ders[]> {
  const [dersler, konular] = await Promise.all([dersSatirlariniGetir(), dersKonulariniGetir()])
  const derseGore = new Map<string, DersKonuSatiri[]>()
  for (const konu of konular) {
    const liste = derseGore.get(konu.ders_id)
    if (liste) liste.push(konu)
    else derseGore.set(konu.ders_id, [konu])
  }
  return dersler.map((d) => dersSatiriniDonustur(d, derseGore.get(d.id) ?? []))
}

/** Günde çalışılabilecek süre (dk); ayar satırı yoksa varsayılan. */
export async function dersKapasitesiniGetir(): Promise<number> {
  const { data, error } = await istemciAl().from('ayarlar').select('ders_kapasite_dk').maybeSingle()
  if (error) throw error
  return data?.ders_kapasite_dk ?? VARSAYILAN_DERS_KAPASITE_DK
}

/**
 * Yedek için bütün satırları pencere sınırı olmadan okur (RLS yalnızca kullanıcının kendi satırlarını verir).
 * Sıralama benzersiz ve değişmeyen sütunlarladır: okuma sürerken gelen yeni oturum sayfaları kaydırmaz.
 */
export async function yedekVerisiniGetir(): Promise<YedekVerisi> {
  const istemci = istemciAl()
  const sayim = { count: 'exact' } as const

  const [
    ayarlar,
    hedefler,
    hedefSurumleri,
    gorevler,
    isaretler,
    gunlukMetrikler,
    oturumlar,
    dersler,
    dersKonulari,
  ] = await Promise.all([
    istemci.from('ayarlar').select('*').maybeSingle(),
    tumSayfalariGetir(
      (ilk, son) => istemci.from('goals').select('*', sayim).order('id').range(ilk, son),
      SAYFA_BOYUTU,
    ),
    tumSayfalariGetir(
      (ilk, son) => istemci.from('goal_versions').select('*', sayim).order('id').range(ilk, son),
      SAYFA_BOYUTU,
    ),
    tumSayfalariGetir(
      (ilk, son) => istemci.from('gorevler').select('*', sayim).order('id').range(ilk, son),
      SAYFA_BOYUTU,
    ),
    tumSayfalariGetir(
      (ilk, son) => istemci.from('manual_marks').select('*', sayim).order('id').range(ilk, son),
      SAYFA_BOYUTU,
    ),
    tumSayfalariGetir(
      (ilk, son) =>
        istemci
          .from('daily_metrics')
          .select('*', sayim)
          .order('tarih')
          .order('metrik')
          .order('kaynak')
          .range(ilk, son),
      SAYFA_BOYUTU,
    ),
    tumSayfalariGetir(
      (ilk, son) =>
        istemci
          .from('sessions')
          .select('cihaz_id, kaynak_oturum_id, kategori, uygulama, baslangic, bitis', sayim)
          .order('id')
          .range(ilk, son),
      SAYFA_BOYUTU,
    ),
    dersSatirlariniGetir(),
    dersKonulariniGetir(),
  ])
  if (ayarlar.error) throw ayarlar.error

  return {
    ayarlar: ayarlar.data,
    hedefler,
    hedefSurumleri,
    gorevler,
    isaretler,
    gunlukMetrikler,
    oturumlar,
    dersler,
    dersKonulari,
  }
}

export async function cihazlariGetir(): Promise<CihazSatiri[]> {
  const { data, error } = await istemciAl()
    .from('devices')
    .select('id, user_id, ad, tur, kapsam, anahtar_onek, olusturuldu, son_gorulme, iptal_edildi')
    .order('olusturuldu', { ascending: false })

  if (error) throw error
  return data ?? []
}
