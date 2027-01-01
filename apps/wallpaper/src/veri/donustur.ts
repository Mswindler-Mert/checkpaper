import {
  gunAnahtariYap,
  VARSAYILAN_AYARLAR,
  VARSAYILAN_DERS_KAPASITE_DK,
  type Ayarlar,
  type Ders,
  type DersKonusu,
  type Girdi,
  type GunlukMetrik,
  type Hedef,
  type HedefSurumu,
  type ManuelIsaret,
  type Oturum,
} from '@checkpaper/core'

type Nesne = Record<string, unknown>

function nesne(deger: unknown, ad: string): Nesne {
  if (typeof deger !== 'object' || deger === null || Array.isArray(deger)) {
    throw new TypeError(`Beklenmeyen veri: ${ad} bir nesne olmalı`)
  }
  return deger as Nesne
}

function dizi(deger: unknown, ad: string): unknown[] {
  if (!Array.isArray(deger)) throw new TypeError(`Beklenmeyen veri: ${ad} bir dizi olmalı`)
  return deger
}

function metin(n: Nesne, alan: string): string {
  const d = n[alan]
  if (typeof d !== 'string') throw new TypeError(`Beklenmeyen veri: ${alan} metin olmalı`)
  return d
}

function sayi(n: Nesne, alan: string): number {
  const d = n[alan]
  if (typeof d !== 'number' || !Number.isFinite(d)) {
    throw new TypeError(`Beklenmeyen veri: ${alan} sayı olmalı`)
  }
  return d
}

function bosOlabilenSayi(n: Nesne, alan: string): number | null {
  return n[alan] === null || n[alan] === undefined ? null : sayi(n, alan)
}

function ayarlariCevir(ham: unknown): Ayarlar {
  if (ham === null || ham === undefined) return { ...VARSAYILAN_AYARLAR }
  const n = nesne(ham, 'ayarlar')
  return {
    gunBaslangici: metin(n, 'gun_baslangici'),
    uyanikBaslangic: metin(n, 'uyanik_baslangic'),
    uyanikBitis: metin(n, 'uyanik_bitis'),
    geceBaslangici: metin(n, 'gece_baslangici'),
    saatDilimi: metin(n, 'saat_dilimi'),
    // Eski sunucu bu alanı göndermez: kural kapalı sayılır.
    geceTasmasiBaslangic:
      n['gece_tasmasi_baslangic'] === undefined || n['gece_tasmasi_baslangic'] === null
        ? null
        : gunAnahtariYap(metin(n, 'gece_tasmasi_baslangic')),
  }
}

function hedefiCevir(ham: unknown): Hedef {
  const n = nesne(ham, 'goals[]')
  const periyot = metin(n, 'periyot')
  const yon = metin(n, 'yon')
  if (periyot !== 'gunluk' && periyot !== 'haftalik') {
    throw new TypeError(`Beklenmeyen veri: periyot "${periyot}"`)
  }
  if (yon !== 'en_az' && yon !== 'en_cok') throw new TypeError(`Beklenmeyen veri: yon "${yon}"`)
  const bitis = n['bitis_tarihi']
  return {
    id: metin(n, 'id'),
    baslik: metin(n, 'baslik'),
    metrik: metin(n, 'metrik'),
    periyot,
    yon,
    sira: sayi(n, 'sira'),
    arkaplandaGoster: n['arkaplanda_goster'] === true,
    bitisTarihi: typeof bitis === 'string' ? gunAnahtariYap(bitis) : null,
  }
}

function surumuCevir(ham: unknown): HedefSurumu {
  const n = nesne(ham, 'goal_versions[]')
  return {
    hedefId: metin(n, 'goal_id'),
    gecerliBaslangic: gunAnahtariYap(metin(n, 'gecerli_baslangic')),
    tamEsik: sayi(n, 'tam_esik'),
    bronzEsik: bosOlabilenSayi(n, 'bronz_esik'),
    aktifGunler: dizi(n['aktif_gunler'], 'aktif_gunler').map((g) => Number(g)),
  }
}

function isareti(ham: unknown): ManuelIsaret {
  const n = nesne(ham, 'manual_marks[]')
  return {
    hedefId: metin(n, 'goal_id'),
    tarih: gunAnahtariYap(metin(n, 'tarih')),
    deger: sayi(n, 'deger'),
    not: typeof n['not'] === 'string' ? n['not'] : '',
  }
}

function metrigiCevir(ham: unknown): GunlukMetrik {
  const n = nesne(ham, 'daily_metrics[]')
  return {
    tarih: gunAnahtariYap(metin(n, 'tarih')),
    metrik: metin(n, 'metrik'),
    kaynak: metin(n, 'kaynak'),
    deger: sayi(n, 'deger'),
  }
}

function oturumuCevir(ham: unknown): Oturum {
  const n = nesne(ham, 'sessions[]')
  const kategori = metin(n, 'kategori')
  if (
    kategori !== 'ders' &&
    kategori !== 'satranc' &&
    kategori !== 'sosyal' &&
    kategori !== 'diger'
  ) {
    throw new TypeError(`Beklenmeyen veri: kategori "${kategori}"`)
  }
  const hamUygulama = n['uygulama']
  if (hamUygulama !== null && hamUygulama !== undefined && typeof hamUygulama !== 'string') {
    throw new TypeError('Beklenmeyen veri: uygulama metin veya null olmalı')
  }
  const baslangicMs = Date.parse(metin(n, 'baslangic'))
  const bitisMs = Date.parse(metin(n, 'bitis'))
  if (Number.isNaN(baslangicMs) || Number.isNaN(bitisMs) || bitisMs < baslangicMs) {
    throw new RangeError('Beklenmeyen veri: oturum zaman aralığı geçersiz')
  }
  return {
    kategori,
    uygulama: typeof hamUygulama === 'string' ? hamUygulama : null,
    baslangicMs,
    bitisMs,
  }
}

function konuyuCevir(ham: unknown): DersKonusu {
  const n = nesne(ham, 'konular[]')
  const durum = metin(n, 'durum')
  if (durum !== 'baslamadi' && durum !== 'anlatildi' && durum !== 'bitti') {
    throw new TypeError(`Beklenmeyen veri: durum "${durum}"`)
  }
  return {
    id: metin(n, 'id'),
    kod: metin(n, 'kod'),
    ad: metin(n, 'ad'),
    sira: sayi(n, 'sira'),
    tahminiDk: bosOlabilenSayi(n, 'tahmini_dk'),
    durum,
    zayif: n['zayif'] === true,
  }
}

function dersiCevir(ham: unknown): Ders {
  const n = nesne(ham, 'dersler[]')
  const tarihMs = typeof n['tarih'] === 'string' ? Date.parse(n['tarih']) : null
  if (Number.isNaN(tarihMs)) throw new RangeError('Beklenmeyen veri: ders tarihi geçersiz')
  return {
    id: metin(n, 'id'),
    kod: metin(n, 'kod'),
    ad: metin(n, 'ad'),
    tur: n['tur'] === 'teslim' ? 'teslim' : 'sinav',
    tarihMs,
    kapsamBelli: n['kapsam_belli'] !== false,
    konular: dizi(n['konular'], 'konular').map(konuyuCevir),
  }
}

/**
 * `cihaz_okuma_verisi` JSON'unu (`snake_case`) `core` girdisine çevirir. Biçim beklenenden farklıysa
 * `TypeError` / `RangeError` fırlatır; çağıran bunu "hata" sayıp önbelleğe düşer.
 * Eski M1 önbellek kayıtlarıyla geriye dönük uyum için `sessions` alanı yoksa boş dizi kabul edilir.
 */
export function apiVerisiniGirdiyeCevir(veri: unknown): Girdi {
  const n = nesne(veri, 'veri')
  return {
    ayarlar: ayarlariCevir(n['ayarlar']),
    hedefler: dizi(n['goals'], 'goals').map(hedefiCevir),
    surumler: dizi(n['goal_versions'], 'goal_versions').map(surumuCevir),
    isaretler: dizi(n['manual_marks'], 'manual_marks').map(isareti),
    metrikler: dizi(n['daily_metrics'], 'daily_metrics').map(metrigiCevir),
    oturumlar: n['sessions'] === undefined ? [] : dizi(n['sessions'], 'sessions').map(oturumuCevir),
    // Eski sunucu ve eski önbellek ders alanlarını taşımaz.
    dersler: n['dersler'] === undefined ? [] : dizi(n['dersler'], 'dersler').map(dersiCevir),
    dersKapasiteDk: bosOlabilenSayi(n, 'ders_kapasite_dk') ?? VARSAYILAN_DERS_KAPASITE_DK,
  }
}
