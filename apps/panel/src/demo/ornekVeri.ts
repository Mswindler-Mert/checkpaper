import {
  gunAnahtari,
  gunEkle,
  haftaBaslangici,
  isoHaftaGunu,
  sonTarihYap,
  type GunAnahtari,
} from '@checkpaper/core'

/** Deneme modunun satırları: tablo adı -> satırlar. Veritabanı satırlarıyla aynı alan adları. */
export type Satir = Record<string, unknown>
export type Tablolar = Record<string, Satir[]>

export const DEMO_KULLANICI = '00000000-0000-4000-8000-000000000001'
const TZ = 'Europe/Istanbul'
const GECMIS_GUN = 200

/** Her açılışta aynı örnek veriyi veren küçük rastgele üreteç (mulberry32). */
function rastgeleYap(tohum: number): () => number {
  let a = tohum
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

let kimlikSayaci = 0
export function yeniKimlik(): string {
  kimlikSayaci += 1
  return `00000000-0000-4000-9000-${kimlikSayaci.toString(16).padStart(12, '0')}`
}

const iki = (n: number) => String(n).padStart(2, '0')
const anMs = (gun: GunAnahtari, dakika: number) =>
  sonTarihYap(gun, `${iki(Math.floor(dakika / 60))}:${iki(dakika % 60)}`, TZ)
const an = (gun: GunAnahtari, dakika: number) => new Date(anMs(gun, dakika)).toISOString()

interface HedefTanimi {
  id: string
  baslik: string
  metrik: string
  periyot: 'gunluk' | 'haftalik'
  yon: 'en_az' | 'en_cok'
  tam: number
  bronz: number | null
}

const HEDEFLER: readonly HedefTanimi[] = [
  {
    id: 'ders',
    baslik: 'Ders çalış',
    metrik: 'ders_dk',
    periyot: 'gunluk',
    yon: 'en_az',
    tam: 150,
    bronz: 30,
  },
  {
    id: 'adim',
    baslik: 'Yürüyüş',
    metrik: 'adim',
    periyot: 'gunluk',
    yon: 'en_az',
    tam: 8000,
    bronz: 4000,
  },
  {
    id: 'satranc',
    baslik: 'Satranç',
    metrik: 'satranc_dk',
    periyot: 'gunluk',
    yon: 'en_az',
    tam: 30,
    bronz: 10,
  },
  {
    id: 'sosyal',
    baslik: 'Sosyal medya',
    metrik: 'sosyal_dk',
    periyot: 'gunluk',
    yon: 'en_cok',
    tam: 60,
    bronz: 90,
  },
  {
    id: 'antrenman',
    baslik: 'Antrenman',
    metrik: 'antrenman_sayisi',
    periyot: 'haftalik',
    yon: 'en_az',
    tam: 4,
    bronz: 3,
  },
]

interface DersTanimi {
  ad: string
  kod: string
  tur: 'sinav' | 'teslim'
  gunSonra: number
  saat: number
  /** Konu adı, dakika, durum. */
  konular: readonly (readonly [string, number, 'baslamadi' | 'anlatildi' | 'bitti'])[]
}

const DERSLER: readonly DersTanimi[] = [
  {
    ad: 'Veritabanı',
    kod: 'VT',
    tur: 'sinav',
    gunSonra: 3,
    saat: 13,
    konular: [
      ['İlişkisel model', 60, 'bitti'],
      ['SQL sorguları', 120, 'bitti'],
      ['Normal formlar', 90, 'anlatildi'],
      ['İndeksler', 75, 'baslamadi'],
      ['Eşzamanlılık', 90, 'baslamadi'],
    ],
  },
  {
    ad: 'Sayısal Analiz',
    kod: 'SA',
    tur: 'sinav',
    gunSonra: 6,
    saat: 10,
    konular: [
      ['Hata analizi', 45, 'bitti'],
      ['Kök bulma', 90, 'anlatildi'],
      ['İnterpolasyon', 90, 'baslamadi'],
      ['Sayısal integral', 75, 'baslamadi'],
    ],
  },
  {
    ad: 'Bilgisayar Ağları',
    kod: 'AG',
    tur: 'teslim',
    gunSonra: 9,
    saat: 23,
    konular: [
      ['Soket ödevi', 180, 'anlatildi'],
      ['Rapor', 60, 'baslamadi'],
    ],
  },
]

/** Bugüne göre kurulan örnek veri: geçmiş günler, bugünün yarısı, yaklaşan sınavlar, geciken işler. */
export function ornekTablolar(simdi: Date): Tablolar {
  kimlikSayaci = 0
  const rastgele = rastgeleYap(20270102)
  const bugun = gunAnahtari(simdi, '04:00', TZ)
  const ilkGun = gunEkle(bugun, -GECMIS_GUN)
  const simdiMs = simdi.getTime()
  const ortak = { user_id: DEMO_KULLANICI, guncellendi: simdi.toISOString() }

  const goals: Satir[] = HEDEFLER.map((h, i) => ({
    ...ortak,
    id: `hedef-${h.id}`,
    baslik: h.baslik,
    metrik: h.metrik,
    periyot: h.periyot,
    yon: h.yon,
    sira: (i + 1) * 10,
    arkaplanda_goster: true,
    bitis_tarihi: null,
    olusturuldu: an(ilkGun, 600),
  }))
  const goal_versions: Satir[] = HEDEFLER.map((h) => ({
    ...ortak,
    id: `surum-${h.id}`,
    goal_id: `hedef-${h.id}`,
    gecerli_baslangic: ilkGun,
    tam_esik: h.tam,
    bronz_esik: h.bronz,
    aktif_gunler: [1, 2, 3, 4, 5, 6, 7],
  }))

  const sessions: Satir[] = []
  const daily_metrics: Satir[] = []
  const manual_marks: Satir[] = []

  const oturumEkle = (
    gun: GunAnahtari,
    basla: number,
    sure: number,
    kategori: string,
    uygulama: string | null,
  ) => {
    const baslangicMs = anMs(gun, basla)
    if (baslangicMs >= simdiMs) return
    const bitisMs = Math.min(simdiMs, baslangicMs + sure * 60_000)
    sessions.push({
      ...ortak,
      id: yeniKimlik(),
      cihaz_id: kategori === 'sosyal' ? 'cihaz-telefon' : 'cihaz-bilgisayar',
      kaynak_oturum_id: yeniKimlik(),
      kategori,
      uygulama,
      baslangic: new Date(baslangicMs).toISOString(),
      bitis: new Date(bitisMs).toISOString(),
    })
  }

  for (let i = GECMIS_GUN; i >= 0; i -= 1) {
    const gun = gunEkle(bugun, -i)
    // Son 11 gün eksiksiz; öncesinde ara sıra boş gün var.
    const bosGun = i > 11 && rastgele() < 0.09
    const hiz = i === 0 ? 1 : 0.75 + rastgele() * 0.7
    if (!bosGun) {
      oturumEkle(gun, 9 * 60 + 10, Math.round(42 * hiz), 'ders', null)
      oturumEkle(gun, 11 * 60 + 20, Math.round(50 * hiz), 'ders', null)
      oturumEkle(gun, 14 * 60 + 5, Math.round(75 * hiz), 'ders', null)
      if (rastgele() < 0.8) oturumEkle(gun, 20 * 60, Math.round(40 * hiz), 'ders', null)
      oturumEkle(gun, 17 * 60 + 15, 32, 'satranc', null)
    }
    oturumEkle(gun, 12 * 60 + 40, 14 + Math.round(rastgele() * 12), 'sosyal', 'instagram.com')
    oturumEkle(gun, 19 * 60, 15 + Math.round(rastgele() * 12), 'sosyal', 'instagram.com')

    const gunIci = i === 0 ? Math.max(0, Math.min(1, (simdi.getHours() - 7) / 16)) : 1
    daily_metrics.push({
      ...ortak,
      tarih: gun,
      metrik: 'adim',
      kaynak: 'health_connect',
      deger: Math.round((bosGun ? 2500 : 8200 + rastgele() * 3000) * gunIci),
    })
    daily_metrics.push({
      ...ortak,
      tarih: gun,
      metrik: 'uyku_dk',
      kaynak: 'health_connect',
      deger: 390 + Math.round(rastgele() * 90),
    })
    if ([1, 3, 5, 6].includes(isoHaftaGunu(gun)) && i > 0 && rastgele() < 0.93) {
      manual_marks.push({
        ...ortak,
        id: yeniKimlik(),
        goal_id: 'hedef-antrenman',
        tarih: gun,
        deger: 1,
        not: ['Push', 'Pull', 'Bacak'][i % 3],
      })
    }
  }

  const gorev = (alanlar: Satir): Satir => ({
    ...ortak,
    id: yeniKimlik(),
    is_adi: '',
    aciklama: '',
    gun: null,
    hafta: null,
    son_tarih: null,
    tahmini_dk: null,
    zorluk: null,
    tekrar: null,
    yapildi: null,
    olusturuldu: an(gunEkle(bugun, -4), 600),
    ...alanlar,
  })
  const yarin = gunEkle(bugun, 1)
  const gorevler: Satir[] = [
    gorev({
      baslik: 'Laboratuvar raporunu düzelt',
      is_adi: 'Bilgisayar Ağları',
      gun: gunEkle(bugun, -2),
      tahmini_dk: 45,
    }),
    gorev({ baslik: 'Kütüphane kitabını geri ver', gun: gunEkle(bugun, -1) }),
    gorev({
      baslik: 'Normal formlar soru çöz',
      is_adi: 'Veritabanı',
      gun: bugun,
      tahmini_dk: 60,
      zorluk: 'orta',
      aciklama: 'Kitaptaki 7. bölüm\n- 1NF, 2NF, 3NF örnekleri\n- BCNF farkı',
    }),
    gorev({
      baslik: 'Soket ödevinin istemcisini yaz',
      is_adi: 'Bilgisayar Ağları',
      gun: bugun,
      tahmini_dk: 90,
      son_tarih: an(bugun, 23 * 60 + 30),
    }),
    gorev({ baslik: 'İngilizce kelime tekrarı', gun: bugun, tahmini_dk: 15, tekrar: 'gunluk' }),
    gorev({ baslik: 'Market', gun: bugun, yapildi: an(bugun, 5 * 60) }),
    gorev({
      baslik: 'Kök bulma özetini çıkar',
      is_adi: 'Sayısal Analiz',
      gun: yarin,
      tahmini_dk: 45,
    }),
    gorev({ baslik: 'Danışmana e-posta at', gun: yarin, tahmini_dk: 10 }),
    gorev({
      baslik: 'Sunucu tarafını bitir',
      is_adi: 'Bilgisayar Ağları',
      gun: gunEkle(bugun, 3),
      tahmini_dk: 120,
      zorluk: 'zor',
    }),
    gorev({
      baslik: 'Oda temizliği',
      hafta: haftaBaslangici(bugun),
      tahmini_dk: 40,
      tekrar: 'haftalik',
    }),
    gorev({ baslik: 'Staj başvurularına bak', tahmini_dk: 60 }),
    gorev({
      baslik: 'Ödev planını çıkar',
      is_adi: 'Bilgisayar Ağları',
      gun: gunEkle(bugun, -3),
      yapildi: an(gunEkle(bugun, -3), 900),
    }),
  ]

  const dersler: Satir[] = DERSLER.map((d) => ({
    ...ortak,
    id: `ders-${d.kod}`,
    ad: d.ad,
    kod: d.kod,
    tur: d.tur,
    kapsam_belli: true,
    tarih: an(gunEkle(bugun, d.gunSonra), d.saat * 60),
    olusturuldu: an(ilkGun, 600),
  }))
  const ders_konulari: Satir[] = DERSLER.flatMap((d) =>
    d.konular.map(([ad, dakika, durum], i) => ({
      ...ortak,
      id: `konu-${d.kod}-${i + 1}`,
      ders_id: `ders-${d.kod}`,
      ad,
      kod: `${d.kod}${i + 1}`,
      sira: i + 1,
      tahmini_dk: dakika,
      durum,
      zayif: i === 2,
      olusturuldu: an(ilkGun, 600),
    })),
  )

  const cihaz = (id: string, ad: string, tur: string, kapsam: string[], dakikaOnce: number) => ({
    ...ortak,
    id,
    ad,
    tur,
    kapsam,
    anahtar_onek: tur === 'heatmap' ? null : 'ck_0rnek',
    olusturuldu: an(ilkGun, 600),
    son_gorulme: new Date(simdiMs - dakikaOnce * 60_000).toISOString(),
    iptal_edildi: null,
  })

  return {
    ayarlar: [
      {
        ...ortak,
        chess_com_kullanici: null,
        ders_kapasite_dk: 300,
        gece_baslangici: '23:00',
        gece_tasmasi_baslangic: null,
        gun_baslangici: '04:00',
        hevy_etkin: false,
        saat_dilimi: TZ,
        uyanik_baslangic: '08:00',
        uyanik_bitis: '24:00',
      },
    ],
    goals,
    goal_versions,
    sessions,
    daily_metrics,
    manual_marks,
    gorevler,
    dersler,
    ders_konulari,
    devices: [
      cihaz('cihaz-bilgisayar', 'Bilgisayar', 'heatmap', ['oturum_yazma'], 4),
      cihaz('cihaz-telefon', 'Telefon', 'android', ['okuma', 'oturum_yazma', 'metrik_yazma'], 11),
      cihaz('cihaz-duvar', 'Duvar kağıdı', 'lively', ['okuma', 'isaret_yazma'], 2),
    ],
  }
}
