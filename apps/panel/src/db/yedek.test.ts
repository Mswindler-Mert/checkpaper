import { describe, expect, it } from 'vitest'

import { tumSayfalariGetir, yedekOlustur, yedekOzeti, type YedekVerisi } from './yedek.ts'

const KULLANICI = '22222222-2222-4222-8222-222222222222'
const HEDEF = '11111111-1111-4111-8111-111111111111'
const GOREV = '66666666-6666-4666-8666-666666666666'
const CIHAZ = '33333333-3333-4333-8333-333333333333'
const SIMDI = new Date('2026-12-25T10:00:00Z')
const DAMGA = '2026-12-20T00:00:00Z'

const VERI: YedekVerisi = {
  ayarlar: {
    user_id: KULLANICI,
    guncellendi: DAMGA,
    gun_baslangici: '04:00:00',
    uyanik_baslangic: '08:00:00',
    uyanik_bitis: '24:00:00',
    gece_baslangici: '23:00:00',
    gece_tasmasi_baslangic: null,
    saat_dilimi: 'Europe/Istanbul',
    ders_kapasite_dk: 360,
    chess_com_kullanici: null,
    hevy_etkin: false,
  },
  hedefler: [
    {
      id: HEDEF,
      user_id: KULLANICI,
      guncellendi: DAMGA,
      baslik: 'Adım',
      metrik: 'adim',
      periyot: 'gunluk',
      yon: 'en_az',
      sira: 0,
      arkaplanda_goster: true,
      bitis_tarihi: '2026-12-24',
      olusturuldu: DAMGA,
    },
  ],
  hedefSurumleri: [
    {
      id: '44444444-4444-4444-8444-444444444444',
      user_id: KULLANICI,
      guncellendi: DAMGA,
      goal_id: HEDEF,
      gecerli_baslangic: '2026-12-01',
      tam_esik: 10000,
      bronz_esik: 5000,
      aktif_gunler: [1, 2, 3, 4, 5, 6, 7],
    },
  ],
  gorevler: [
    {
      id: GOREV,
      user_id: KULLANICI,
      guncellendi: DAMGA,
      baslik: 'Model eğit',
      is_adi: 'ML projesi',
      aciklama: '1. Veriyi temizle\n2. Modeli eğit',
      gun: '2026-12-28',
      hafta: null,
      son_tarih: '2026-12-30T21:00:00+00:00',
      tahmini_dk: 45,
      zorluk: 'orta',
      tekrar: 'haftalik',
      yapildi: null,
      olusturuldu: DAMGA,
    },
  ],
  isaretler: [
    {
      id: '55555555-5555-4555-8555-555555555555',
      user_id: KULLANICI,
      guncellendi: DAMGA,
      goal_id: HEDEF,
      tarih: '2026-12-02',
      deger: 1,
      not: 'Push "1"',
    },
  ],
  gunlukMetrikler: [
    {
      user_id: KULLANICI,
      guncellendi: DAMGA,
      tarih: '2026-12-02',
      metrik: 'adim',
      kaynak: 'health_connect',
      deger: 7340,
    },
  ],
  oturumlar: [
    {
      cihaz_id: CIHAZ,
      kaynak_oturum_id: 'a'.repeat(64),
      kategori: 'sosyal',
      uygulama: 'com.instagram.android',
      baslangic: '2026-12-02T10:00:00+00:00',
      bitis: '2026-12-02T10:05:00+00:00',
    },
  ],
  dersler: [
    {
      id: '77777777-7777-4777-8777-777777777777',
      user_id: KULLANICI,
      guncellendi: DAMGA,
      kod: 'numeric',
      ad: 'Numeric',
      tur: 'sinav',
      tarih: '2027-01-04T10:00:00+00:00',
      kapsam_belli: true,
      olusturuldu: DAMGA,
    },
  ],
  dersKonulari: [
    {
      id: '88888888-8888-4888-8888-888888888888',
      user_id: KULLANICI,
      guncellendi: DAMGA,
      ders_id: '77777777-7777-4777-8777-777777777777',
      kod: 'k01',
      ad: 'Simpson',
      sira: 1,
      tahmini_dk: 60,
      durum: 'anlatildi',
      zayif: false,
      olusturuldu: DAMGA,
    },
  ],
}

describe('yedekOlustur', () => {
  it('surum numarali tek dosyada butun tablolari tasir ve JSON turunda bozulmaz', () => {
    const yedek = yedekOlustur(VERI, SIMDI)
    expect(yedek).toMatchObject({
      bicim: 'checkpaper-yedek',
      surum: 1,
      olusturuldu: '2026-12-25T10:00:00.000Z',
      ayarlar: { gun_baslangici: '04:00:00', gece_tasmasi_baslangic: null },
      hedefler: [{ id: HEDEF, baslik: 'Adım', bitis_tarihi: '2026-12-24' }],
      hedef_surumleri: [{ goal_id: HEDEF, tam_esik: 10000, bronz_esik: 5000 }],
      gorevler: [
        {
          id: GOREV,
          baslik: 'Model eğit',
          is_adi: 'ML projesi',
          aciklama: '1. Veriyi temizle\n2. Modeli eğit',
          gun: '2026-12-28',
          hafta: null,
          son_tarih: '2026-12-30T21:00:00+00:00',
          tahmini_dk: 45,
          zorluk: 'orta',
          tekrar: 'haftalik',
          yapildi: null,
          olusturuldu: DAMGA,
        },
      ],
      isaretler: [{ goal_id: HEDEF, tarih: '2026-12-02', deger: 1, not: 'Push "1"' }],
      gunluk_metrikler: [{ tarih: '2026-12-02', kaynak: 'health_connect', deger: 7340 }],
    })
    expect(yedek.oturumlar).toEqual(VERI.oturumlar)
    expect(yedek.dersler).toMatchObject([{ kod: 'numeric', tarih: '2027-01-04T10:00:00+00:00' }])
    expect(yedek.ders_konulari).toMatchObject([{ kod: 'k01', tahmini_dk: 60, durum: 'anlatildi' }])
    expect(JSON.parse(JSON.stringify(yedek))).toEqual(yedek)
  })

  it('kullanici kimligi ve listede olmayan sutunlar (or. anahtar ozeti) dosyaya girmez', () => {
    const sizan = { anahtar_hash: 'GIZLI', anahtar_onek: 'ck_GIZLI' }
    const oturum = { ...VERI.oturumlar[0]!, ...sizan, user_id: KULLANICI }
    const hedef = { ...VERI.hedefler[0]!, ...sizan }
    const gorev = { ...VERI.gorevler[0]!, ...sizan }
    const metin = JSON.stringify(
      yedekOlustur({ ...VERI, oturumlar: [oturum], hedefler: [hedef], gorevler: [gorev] }, SIMDI),
    )
    expect(metin).not.toContain('GIZLI')
    expect(metin).not.toContain(KULLANICI)
    expect(metin).not.toMatch(/anahtar|cihazlar|guncellendi/)
  })

  it('ayar satiri ve veri yokken de gecerli dosya uretir', () => {
    const bos = yedekOlustur(
      {
        ayarlar: null,
        hedefler: [],
        hedefSurumleri: [],
        gorevler: [],
        isaretler: [],
        gunlukMetrikler: [],
        oturumlar: [],
        dersler: [],
        dersKonulari: [],
      },
      SIMDI,
    )
    expect(bos.ayarlar).toBeNull()
    expect(bos.gorevler).toEqual([])
    expect(bos.oturumlar).toEqual([])
  })

  it('gorev satirinda tekrar alani yoksa yedekte null yazar', () => {
    const eskiGorev = Object.fromEntries(
      Object.entries(VERI.gorevler[0]!).filter(([anahtar]) => anahtar !== 'tekrar'),
    ) as unknown as YedekVerisi['gorevler'][number]
    const yedek = yedekOlustur({ ...VERI, gorevler: [eskiGorev] }, SIMDI)
    expect(yedek.gorevler[0]?.tekrar).toBeNull()
  })

  it('ozet metni sayilari Turkce bicimle yazar', () => {
    const oturumlar = Array.from({ length: 2233 }, () => VERI.oturumlar[0]!)
    expect(yedekOzeti(yedekOlustur({ ...VERI, oturumlar }, SIMDI))).toBe(
      '1 hedef, 1 görev, 1 ders, 1 işaret, 1 günlük metrik, 2.233 oturum',
    )
  })
})

describe('tumSayfalariGetir', () => {
  const tablo = (toplam: number, sunucuSiniri = Infinity) => {
    const satirlar = Array.from({ length: toplam }, (_, i) => i)
    const istekler: [number, number][] = []
    return {
      satirlar,
      istekler,
      getir: async (ilk: number, son: number) => {
        istekler.push([ilk, son])
        const data = satirlar.slice(ilk, Math.min(son + 1, ilk + sunucuSiniri))
        return { data, count: toplam, error: null }
      },
    }
  }

  it("1000'lik sayfalarla hepsini okur, tam dolu son sayfadan sonra bos istek atmaz", async () => {
    const t = tablo(2000)
    expect(await tumSayfalariGetir(t.getir, 1000)).toEqual(t.satirlar)
    expect(t.istekler).toEqual([
      [0, 999],
      [1000, 1999],
    ])
  })

  it('yarim son sayfayi ve bos tabloyu okur', async () => {
    const t = tablo(2233)
    expect(await tumSayfalariGetir(t.getir, 1000)).toEqual(t.satirlar)
    expect(await tumSayfalariGetir(tablo(0).getir, 1000)).toEqual([])
  })

  it('sunucu sayfayi daha kisa keserse de satir atlamaz', async () => {
    const t = tablo(1200, 500)
    expect(await tumSayfalariGetir(t.getir, 1000)).toEqual(t.satirlar)
  })

  it('hata ya da eksik okumada yarim yedek dondurmez', async () => {
    const hata = new Error('ag')
    await expect(
      tumSayfalariGetir(async () => ({ data: null, count: null, error: hata }), 1000),
    ).rejects.toBe(hata)
    await expect(
      tumSayfalariGetir(async () => ({ data: [], count: 5, error: null }), 1000),
    ).rejects.toThrow('okunamadı')
    await expect(
      tumSayfalariGetir(async () => ({ data: [1], count: null, error: null }), 1000),
    ).rejects.toThrow('satır sayısını')
  })
})
