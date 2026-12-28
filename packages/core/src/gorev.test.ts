import { describe, expect, it } from 'vitest'

import {
  gecikmeNedeni,
  gorevBolumu,
  gorevDogrula,
  gorevOzeti,
  gorevleriGrupla,
  haftaGorunumu,
  isAnahtari,
  isIlerlemeleri,
  islereGoreGrupla,
  kalanDakika,
  sonTarihCoz,
  sonTarihYap,
  type Gorev,
  type GorevAyarlari,
  type GorevGirdisi,
} from './gorev.ts'
import { gunAnahtari, gunAnahtariYap, haftaBaslangici, haftaSonu, type GunAnahtari } from './gun.ts'

const AYARLAR: GorevAyarlari = {
  gunBaslangici: '04:00',
  saatDilimi: 'Europe/Istanbul',
}

const g = (tarih: string): GunAnahtari => gunAnahtariYap(tarih)
const istMs = (tarih: string, saat: string): number =>
  sonTarihYap(g(tarih), saat, AYARLAR.saatDilimi)
const istAn = (tarih: string, saat: string): Date => new Date(istMs(tarih, saat))

function gorevYap(alanlar: Partial<Gorev> = {}): Gorev {
  return {
    id: 'g-1',
    baslik: 'Örnek görev',
    isAdi: '',
    aciklama: '',
    gun: null,
    hafta: null,
    sonTarihMs: null,
    tahminiDk: null,
    zorluk: null,
    tekrar: null,
    yapildiMs: null,
    olusturulduMs: istMs('2026-12-20', '10:00'),
    ...alanlar,
  }
}

function girdiYap(alanlar: Partial<GorevGirdisi> = {}): GorevGirdisi {
  return {
    baslik: 'Veri temizle',
    isAdi: 'ML projesi',
    aciklama: '',
    gun: null,
    hafta: null,
    sonTarihMs: null,
    tahminiDk: null,
    zorluk: null,
    tekrar: null,
    ...alanlar,
  }
}

describe('gorevDogrula', () => {
  it('geçerli tam ve sade girdileri kabul eder', () => {
    expect(gorevDogrula(girdiYap())).toBeNull()
    expect(
      gorevDogrula(
        girdiYap({
          baslik: `  ${'a'.repeat(120)}  `,
          isAdi: `  ${'b'.repeat(60)}  `,
          aciklama: `  ${'c'.repeat(2000)}\n${'d'.repeat(1999)}  `,
          hafta: g('2026-12-28'),
          sonTarihMs: istMs('2026-12-30', '23:59'),
          tahminiDk: 6000,
          zorluk: 'zor',
        }),
      ),
    ).toBeNull()
    expect(
      gorevDogrula(
        girdiYap({
          gun: g('2026-12-29'),
          tahminiDk: 1,
          zorluk: 'kolay',
        }),
      ),
    ).toBeNull()
  })

  it('başlık, iş adı ve açıklama sınırlarını denetler', () => {
    expect(gorevDogrula(girdiYap({ baslik: '' }))).not.toBeNull()
    expect(gorevDogrula(girdiYap({ baslik: '   ' }))).not.toBeNull()
    expect(gorevDogrula(girdiYap({ baslik: 'a'.repeat(121) }))).not.toBeNull()
    expect(gorevDogrula(girdiYap({ isAdi: 'b'.repeat(61) }))).not.toBeNull()
    expect(gorevDogrula(girdiYap({ aciklama: 'c'.repeat(4001) }))).not.toBeNull()
    expect(
      gorevDogrula(girdiYap({ aciklama: `${'c'.repeat(2000)}\n${'d'.repeat(2000)}` })),
    ).not.toBeNull()
  })

  it('gun ve hafta çakışmasını ve pazartesi kuralını denetler', () => {
    expect(gorevDogrula(girdiYap({ gun: g('2026-12-28'), hafta: g('2026-12-28') }))).not.toBeNull()
    // 2026-12-29 Salı, 2026-12-27 Pazar
    expect(gorevDogrula(girdiYap({ hafta: g('2026-12-29') }))).not.toBeNull()
    expect(gorevDogrula(girdiYap({ hafta: g('2026-12-27') }))).not.toBeNull()
    expect(gorevDogrula(girdiYap({ gun: '2026-02-30' as GunAnahtari }))).not.toBeNull()
    expect(gorevDogrula(girdiYap({ hafta: '2026-13-01' as GunAnahtari }))).not.toBeNull()
  })

  it('son tarih, tahmini süre ve zorluk değerlerini denetler', () => {
    expect(gorevDogrula(girdiYap({ sonTarihMs: Number.NaN }))).not.toBeNull()
    expect(gorevDogrula(girdiYap({ sonTarihMs: Number.POSITIVE_INFINITY }))).not.toBeNull()
    expect(gorevDogrula(girdiYap({ tahminiDk: 0 }))).not.toBeNull()
    expect(gorevDogrula(girdiYap({ tahminiDk: -10 }))).not.toBeNull()
    expect(gorevDogrula(girdiYap({ tahminiDk: 6001 }))).not.toBeNull()
    expect(gorevDogrula(girdiYap({ tahminiDk: 12.5 }))).not.toBeNull()
    expect(gorevDogrula(girdiYap({ zorluk: 'imkansiz' as Gorev['zorluk'] }))).not.toBeNull()
  })

  it('tekrar kurallarını denetler', () => {
    expect(gorevDogrula(girdiYap({ gun: g('2026-12-29'), tekrar: 'gunluk' }))).toBeNull()
    expect(
      gorevDogrula(girdiYap({ sonTarihMs: istMs('2026-12-29', '18:00'), tekrar: 'gunluk' })),
    ).toBeNull()
    expect(gorevDogrula(girdiYap({ gun: g('2026-12-29'), tekrar: 'haftalik' }))).toBeNull()
    expect(gorevDogrula(girdiYap({ hafta: g('2026-12-28'), tekrar: 'haftalik' }))).toBeNull()
    expect(
      gorevDogrula(girdiYap({ sonTarihMs: istMs('2026-12-29', '18:00'), tekrar: 'haftalik' })),
    ).toBeNull()

    expect(gorevDogrula(girdiYap({ tekrar: 'gunluk' }))).not.toBeNull()
    expect(gorevDogrula(girdiYap({ tekrar: 'haftalik' }))).not.toBeNull()
    expect(gorevDogrula(girdiYap({ hafta: g('2026-12-28'), tekrar: 'gunluk' }))).not.toBeNull()
    expect(
      gorevDogrula(
        girdiYap({
          hafta: g('2026-12-28'),
          sonTarihMs: istMs('2026-12-30', '18:00'),
          tekrar: 'gunluk',
        }),
      ),
    ).not.toBeNull()
    expect(
      gorevDogrula(girdiYap({ gun: g('2026-12-29'), tekrar: 'aylik' as Gorev['tekrar'] })),
    ).not.toBeNull()
  })
})

describe('sonTarihYap ve sonTarihCoz', () => {
  it('takvim günü ve duvar saatini tersinir çevirir', () => {
    const ms = sonTarihYap(g('2026-12-31'), '00:00', 'Europe/Istanbul')
    expect(ms).toBe(Date.parse('2026-12-30T21:00:00.000Z'))
    expect(sonTarihCoz(ms, 'Europe/Istanbul')).toEqual({
      tarih: '2026-12-31',
      saat: '00:00',
    })
    // 04:00 gün sınırıyla mantıksal günü 30 Aralık'tır.
    expect(gunAnahtari(new Date(ms), '04:00', 'Europe/Istanbul')).toBe('2026-12-30')

    const aksam = sonTarihYap(g('2026-07-15'), '09:05', 'Europe/Berlin')
    expect(sonTarihCoz(aksam, 'Europe/Berlin')).toEqual({
      tarih: '2026-07-15',
      saat: '09:05',
    })
  })

  it.each(['24:00', '9:00', '25:00', '12:60', '', '12.30'])(
    'geçersiz saat biçiminde RangeError fırlatır: %j',
    (saat) => {
      expect(() => sonTarihYap(g('2026-12-30'), saat, 'Europe/Istanbul')).toThrow(RangeError)
    },
  )

  it('geçersiz milisaniyede sonTarihCoz RangeError fırlatır', () => {
    expect(() => sonTarihCoz(Number.NaN, 'Europe/Istanbul')).toThrow(RangeError)
    expect(() => sonTarihCoz(Number.POSITIVE_INFINITY, 'Europe/Istanbul')).toThrow(RangeError)
  })
})

describe('gecikmeNedeni', () => {
  const bugun = g('2026-12-27') // Pazar; hafta başlangıcı 2026-12-21
  const simdi = istAn('2026-12-27', '15:00')

  it('bitmiş görevler için her zaman null döner', () => {
    const bitmis = gorevYap({
      gun: g('2026-12-20'),
      sonTarihMs: istMs('2026-12-20', '10:00'),
      yapildiMs: istMs('2026-12-27', '12:00'),
    })
    expect(gecikmeNedeni(bitmis, bugun, simdi)).toBeNull()
  })

  it('tam son tarih anında son_tarih, 1 ms öncesinde gecikmemiş sayılır', () => {
    const tamAn = istMs('2026-12-27', '15:00')
    const gorev = gorevYap({ sonTarihMs: tamAn })
    expect(gecikmeNedeni(gorev, bugun, new Date(tamAn))).toBe('son_tarih')
    expect(gecikmeNedeni(gorev, bugun, new Date(tamAn - 1))).toBeNull()
  })

  it('son_tarih, gun ve hafta önceliğini uygular', () => {
    expect(
      gecikmeNedeni(
        gorevYap({ gun: g('2026-12-26'), sonTarihMs: istMs('2026-12-27', '14:00') }),
        bugun,
        simdi,
      ),
    ).toBe('son_tarih')
    expect(gecikmeNedeni(gorevYap({ gun: g('2026-12-26') }), bugun, simdi)).toBe('gun')
    expect(gecikmeNedeni(gorevYap({ gun: g('2026-12-27') }), bugun, simdi)).toBeNull()
    expect(gecikmeNedeni(gorevYap({ hafta: g('2026-12-14') }), bugun, simdi)).toBe('hafta')
    expect(gecikmeNedeni(gorevYap({ hafta: g('2026-12-21') }), bugun, simdi)).toBeNull()
    expect(gecikmeNedeni(gorevYap(), bugun, simdi)).toBeNull()
  })
})

describe('gorevBolumu (bitmemiş görevler ve tarih sınırları)', () => {
  it('04:00 öncesi teslim (31 Aralık 00:00) 30 Aralık gününün işidir', () => {
    const teslimMs = istMs('2026-12-31', '00:00')
    const gorev = gorevYap({ sonTarihMs: teslimMs })
    // 30 Aralık 22:00 -> son tarih mantıksal günü 30 Aralık -> bugun
    expect(gorevBolumu(gorev, g('2026-12-30'), istAn('2026-12-30', '22:00'), AYARLAR)).toBe('bugun')
    // 31 Aralık 00:00 -> tam son tarih anı -> geciken
    expect(gorevBolumu(gorev, g('2026-12-30'), new Date(teslimMs), AYARLAR)).toBe('geciken')
    // 29 Aralık 12:00 -> 30 Aralık aynı haftada (2026-12-28..2027-01-03) -> hafta
    expect(gorevBolumu(gorev, g('2026-12-29'), istAn('2026-12-29', '12:00'), AYARLAR)).toBe('hafta')
  })

  it('pazar / pazartesi sınırında hafta bölümü doğru değişir', () => {
    const eskiHaftaGorevi = gorevYap({ hafta: g('2026-12-21') })
    const yeniHaftaGorevi = gorevYap({ hafta: g('2026-12-28') })

    // Pazar 2026-12-27 23:00 -> 2026-12-21 bu hafta, 2026-12-28 sonra
    expect(
      gorevBolumu(eskiHaftaGorevi, g('2026-12-27'), istAn('2026-12-27', '23:00'), AYARLAR),
    ).toBe('hafta')
    expect(
      gorevBolumu(yeniHaftaGorevi, g('2026-12-27'), istAn('2026-12-27', '23:00'), AYARLAR),
    ).toBe('sonra')

    // Pazartesi 2026-12-28 02:00 (04:00 öncesi) -> mantıksal gün hâlâ Pazar 2026-12-27
    expect(
      gorevBolumu(eskiHaftaGorevi, g('2026-12-27'), istAn('2026-12-28', '02:00'), AYARLAR),
    ).toBe('hafta')

    // Pazartesi 2026-12-28 04:00 -> yeni hafta başladı
    expect(
      gorevBolumu(eskiHaftaGorevi, g('2026-12-28'), istAn('2026-12-28', '04:00'), AYARLAR),
    ).toBe('geciken')
    expect(
      gorevBolumu(yeniHaftaGorevi, g('2026-12-28'), istAn('2026-12-28', '04:00'), AYARLAR),
    ).toBe('hafta')
  })

  it('yıl geçişi haftasında (31 Aralık -> 1 Ocak) görevler aynı haftada kalır', () => {
    // 2026-12-28 Pazartesi ... 2027-01-03 Pazar
    const simdi = istAn('2026-12-31', '14:00')
    const bugun = g('2026-12-31')
    expect(gorevBolumu(gorevYap({ gun: g('2027-01-01') }), bugun, simdi, AYARLAR)).toBe('hafta')
    expect(gorevBolumu(gorevYap({ gun: g('2027-01-03') }), bugun, simdi, AYARLAR)).toBe('hafta')
    expect(
      gorevBolumu(gorevYap({ sonTarihMs: istMs('2027-01-03', '20:00') }), bugun, simdi, AYARLAR),
    ).toBe('hafta')
    expect(gorevBolumu(gorevYap({ gun: g('2027-01-04') }), bugun, simdi, AYARLAR)).toBe('sonra')
    expect(gorevBolumu(gorevYap(), bugun, simdi, AYARLAR)).toBe('sonra')
  })

  it('gece taşmasında son tarih mantıksal günü bugünden önceyse bugun döner', () => {
    // Son tarih 2026-12-28 03:30 (mantıksal gün 2026-12-27), saat henüz 03:00 ama bugun 2026-12-28 verilmişse
    const gorev = gorevYap({ sonTarihMs: istMs('2026-12-28', '03:30') })
    expect(gorevBolumu(gorev, g('2026-12-28'), istAn('2026-12-28', '03:00'), AYARLAR)).toBe('bugun')

    // Gece taşması: saat 2026-12-28 05:00, aktif gün hâlâ 2026-12-27; son tarih 05:30 (henüz geçmedi)
    const geceTasmasiGorev = gorevYap({
      gun: g('2026-12-27'),
      sonTarihMs: istMs('2026-12-28', '05:30'),
    })
    expect(
      gorevBolumu(geceTasmasiGorev, g('2026-12-27'), istAn('2026-12-28', '05:00'), AYARLAR),
    ).toBe('bugun')
  })
})

describe('gorevBolumu (bitmiş görevlerin yerinde kalması)', () => {
  // 2026-12-30 Çarşamba (hafta: 2026-12-28 .. 2027-01-03)
  const bugun = g('2026-12-30')
  const simdi = istAn('2026-12-30', '16:00')

  it('planına göre bugün/hafta/sonra bölümünde olan bitmiş görev yerinde kalır', () => {
    const dunBitti = istMs('2026-12-29', '10:00')
    const gecenHaftaBitti = istMs('2026-12-22', '10:00')

    expect(
      gorevBolumu(gorevYap({ gun: g('2026-12-30'), yapildiMs: dunBitti }), bugun, simdi, AYARLAR),
    ).toBe('bugun')
    expect(
      gorevBolumu(
        gorevYap({ gun: g('2027-01-02'), yapildiMs: gecenHaftaBitti }),
        bugun,
        simdi,
        AYARLAR,
      ),
    ).toBe('hafta')
    expect(
      gorevBolumu(
        gorevYap({ hafta: g('2026-12-28'), yapildiMs: gecenHaftaBitti }),
        bugun,
        simdi,
        AYARLAR,
      ),
    ).toBe('hafta')
    expect(
      gorevBolumu(
        gorevYap({ gun: g('2027-01-10'), yapildiMs: gecenHaftaBitti }),
        bugun,
        simdi,
        AYARLAR,
      ),
    ).toBe('sonra')
  })

  it('son tarihi bugün olup saati geçmiş bitmiş görev bugun bölümünde kalır', () => {
    const sabahTeslim = istMs('2026-12-30', '10:00')
    expect(
      gorevBolumu(
        gorevYap({ sonTarihMs: sabahTeslim, yapildiMs: istMs('2026-12-22', '12:00') }),
        bugun,
        simdi,
        AYARLAR,
      ),
    ).toBe('bugun')
  })

  it('planı geçmiş bitmiş görev bittiği gün/haftaya göre bugun, hafta veya biten olur', () => {
    const gecmisPlan = { gun: g('2026-12-20') }
    expect(
      gorevBolumu(
        gorevYap({ ...gecmisPlan, yapildiMs: istMs('2026-12-30', '11:00') }),
        bugun,
        simdi,
        AYARLAR,
      ),
    ).toBe('bugun')
    expect(
      gorevBolumu(
        gorevYap({ ...gecmisPlan, yapildiMs: istMs('2026-12-28', '11:00') }),
        bugun,
        simdi,
        AYARLAR,
      ),
    ).toBe('hafta')
    expect(
      gorevBolumu(
        gorevYap({ ...gecmisPlan, yapildiMs: istMs('2026-12-27', '11:00') }),
        bugun,
        simdi,
        AYARLAR,
      ),
    ).toBe('biten')
  })

  it('gece taşmasında 04:00 sonrası bitirilen gecikmiş görev bugun bölümünde kalır', () => {
    // Pazar 2026-12-27 gecesi taşmış: saat Pazartesi 04:45 ama aktif bugun hâlâ 2026-12-27
    const gorev = gorevYap({
      gun: g('2026-12-25'),
      yapildiMs: istMs('2026-12-28', '04:45'),
    })
    expect(gorevBolumu(gorev, g('2026-12-27'), istAn('2026-12-28', '04:45'), AYARLAR)).toBe('bugun')
  })

  it('tarihsiz bitmiş görev bu hafta bittiyse sonra, daha eskiyse biten olur', () => {
    expect(
      gorevBolumu(gorevYap({ yapildiMs: istMs('2026-12-30', '10:00') }), bugun, simdi, AYARLAR),
    ).toBe('sonra')
    expect(
      gorevBolumu(gorevYap({ yapildiMs: istMs('2026-12-28', '10:00') }), bugun, simdi, AYARLAR),
    ).toBe('sonra')
    expect(
      gorevBolumu(gorevYap({ yapildiMs: istMs('2026-12-27', '23:00') }), bugun, simdi, AYARLAR),
    ).toBe('biten')
  })
})

describe('gorevleriGrupla', () => {
  it('girdiyi değiştirmeden gruplar ve her bölümü doğru sıralar', () => {
    const bugun = g('2026-12-30') // Çarşamba (hafta: 2026-12-28 .. 2027-01-03)
    const simdi = istAn('2026-12-30', '12:00')

    const bugunBiten = gorevYap({
      id: 'b-biten',
      gun: bugun,
      yapildiMs: istMs('2026-12-30', '09:00'),
    })
    const bugunGunPlanliB = gorevYap({
      id: 'b-gun-2',
      gun: bugun,
      olusturulduMs: istMs('2026-12-20', '10:00'),
    })
    const bugunGunPlanliA = gorevYap({
      id: 'b-gun-1',
      gun: bugun,
      olusturulduMs: istMs('2026-12-20', '10:00'),
    })
    const bugunSonTarihli = gorevYap({
      id: 'b-teslim',
      sonTarihMs: istMs('2026-12-30', '18:00'),
      olusturulduMs: istMs('2026-12-25', '10:00'),
    })

    const haftaPlanli = gorevYap({ id: 'h-hafta', hafta: g('2026-12-28') })
    const haftaCuma = gorevYap({ id: 'h-cuma', gun: g('2027-01-01') })

    const sonraTarihsizEski = gorevYap({
      id: 's-yok-1',
      olusturulduMs: istMs('2026-12-10', '10:00'),
    })
    const sonraTarihsizYeni = gorevYap({
      id: 's-yok-2',
      olusturulduMs: istMs('2026-12-15', '10:00'),
    })
    const sonraGelecek = gorevYap({
      id: 's-gelecek',
      gun: g('2027-01-05'),
      olusturulduMs: istMs('2026-12-29', '10:00'),
    })

    const bitenEski = gorevYap({
      id: 'x-eski',
      yapildiMs: istMs('2026-12-20', '10:00'),
    })
    const bitenYeni = gorevYap({
      id: 'x-yeni',
      yapildiMs: istMs('2026-12-25', '10:00'),
    })

    const geciken = gorevYap({ id: 'g-gec', gun: g('2026-12-28') })

    const girdi = [
      bugunBiten,
      bugunGunPlanliB,
      bugunSonTarihli,
      bugunGunPlanliA,
      haftaPlanli,
      haftaCuma,
      sonraTarihsizYeni,
      sonraTarihsizEski,
      sonraGelecek,
      bitenEski,
      bitenYeni,
      geciken,
    ]
    const kopya = [...girdi]

    const gruplar = gorevleriGrupla(girdi, bugun, simdi, AYARLAR)

    expect(girdi).toEqual(kopya)
    expect(gruplar.geciken.map((x) => x.id)).toEqual(['g-gec'])
    expect(gruplar.bugun.map((x) => x.id)).toEqual(['b-teslim', 'b-gun-1', 'b-gun-2', 'b-biten'])
    expect(gruplar.hafta.map((x) => x.id)).toEqual(['h-cuma', 'h-hafta'])
    expect(gruplar.sonra.map((x) => x.id)).toEqual(['s-gelecek', 's-yok-1', 's-yok-2'])
    expect(gruplar.biten.map((x) => x.id)).toEqual(['x-yeni', 'x-eski'])
  })
})

describe('isAnahtari, isIlerlemeleri ve kalanDakika', () => {
  it('iş anahtarında boşlukları atar ve Türkçe büyük/küçük harf kuralını uygular', () => {
    expect(isAnahtari('  ML Projesi  ')).toBe('ml projesi')
    expect(isAnahtari('ml projesi')).toBe('ml projesi')
    expect(isAnahtari('İstatistik')).toBe('istatistik')
    expect(isAnahtari('Işık')).toBe('ışık')
    expect(isAnahtari('   ')).toBe('')
  })

  it('iş ilerlemelerini büyük/küçük harf duyarsız gruplar ve boş iş adlarını dışlar', () => {
    const harita = isIlerlemeleri([
      gorevYap({ id: '1', isAdi: 'ML Projesi', yapildiMs: istMs('2026-12-27', '10:00') }),
      gorevYap({ id: '2', isAdi: ' ml projesi ', yapildiMs: null }),
      gorevYap({ id: '3', isAdi: 'İstatistik', yapildiMs: istMs('2026-12-27', '11:00') }),
      gorevYap({ id: '4', isAdi: 'istatistik', yapildiMs: istMs('2026-12-27', '12:00') }),
      gorevYap({ id: '5', isAdi: 'Işık', yapildiMs: null }),
      gorevYap({ id: '6', isAdi: 'ışık', yapildiMs: istMs('2026-12-27', '13:00') }),
      gorevYap({ id: '7', isAdi: '' }),
      gorevYap({ id: '8', isAdi: '   ' }),
    ])

    expect(harita.size).toBe(3)
    expect(harita.get('ml projesi')).toEqual({ biten: 1, toplam: 2 })
    expect(harita.get('istatistik')).toEqual({ biten: 2, toplam: 2 })
    expect(harita.get('ışık')).toEqual({ biten: 1, toplam: 2 })
    expect(harita.has('')).toBe(false)
  })

  it('kalanDakika yalnızca bitmemişlerin tahmini süresini toplar', () => {
    expect(
      kalanDakika([
        gorevYap({ id: '1', tahminiDk: 30, yapildiMs: null }),
        gorevYap({ id: '2', tahminiDk: 45, yapildiMs: null }),
        gorevYap({ id: '3', tahminiDk: null, yapildiMs: null }),
        gorevYap({ id: '4', tahminiDk: 120, yapildiMs: istMs('2026-12-27', '10:00') }),
      ]),
    ).toBe(75)
    expect(kalanDakika([])).toBe(0)
  })
})

describe('haftaGorunumu', () => {
  // 2026-12-30 Çarşamba; ISO haftası: 2026-12-28 (Pzt) .. 2027-01-03 (Paz)
  const bugun = g('2026-12-30')
  const simdi = istAn('2026-12-30', '15:00')

  it('yer seçimi kurallarını (a)-(f) öncelik sırasıyla uygular ve boş günleri döndürmez', () => {
    // (a) gun bu hafta içinde (gecikmiş Pzt, bugün Çar, gelecek Cum)
    const pztGeciken = gorevYap({ id: 'a-pzt', gun: g('2026-12-28') })
    const carBugun = gorevYap({ id: 'a-car', gun: bugun })
    const cumPlan = gorevYap({
      id: 'a-cum',
      gun: g('2027-01-01'),
      sonTarihMs: istMs('2027-01-02', '18:00'),
    })

    // (b) gun yok ve son tarih bu hafta (hafta === bu hafta olsa bile son tarih gününe gider)
    const haftaVeTeslim = gorevYap({
      id: 'b-hafta-teslim',
      hafta: g('2026-12-28'),
      sonTarihMs: istMs('2026-12-31', '18:00'),
    })
    const geceTeslim = gorevYap({
      id: 'b-gece-teslim',
      // 31 Aralık 00:00 -> 04:00 gün sınırıyla 30 Aralık
      sonTarihMs: istMs('2026-12-31', '00:00'),
    })
    const pztTeslimGeciken = gorevYap({
      id: 'b-pzt-geciken',
      sonTarihMs: istMs('2026-12-28', '12:00'),
    })

    // (c) hafta === bu hafta ve bu haftada son tarih yok -> gunsuz
    const gunsuzSade = gorevYap({ id: 'c-gunsuz', hafta: g('2026-12-28') })
    const gunsuzGelecekTeslim = gorevYap({
      id: 'c-gelecek-teslim',
      hafta: g('2026-12-28'),
      sonTarihMs: istMs('2027-01-10', '18:00'),
    })

    // (d) gun başka haftada ama son tarih bu haftada -> son tarih günü
    const gelecekGunBuHaftaTeslim = gorevYap({
      id: 'd-gelecek-gun',
      gun: g('2027-01-06'),
      sonTarihMs: istMs('2027-01-02', '12:00'),
    })

    // (e) planı geçmiş ama bugün bitmiş -> bugun
    const gecmisBugunBitti = gorevYap({
      id: 'e-bugun-bitti',
      gun: g('2026-12-20'),
      yapildiMs: istMs('2026-12-30', '11:00'),
    })

    // (f) planı geçmiş ama bu haftanın erken bir gününde bitmiş -> bittiği mantıksal gün (Salı)
    const gecmisSaliBitti = gorevYap({
      id: 'f-sali-bitti',
      hafta: g('2026-12-14'),
      yapildiMs: istMs('2026-12-29', '16:00'),
    })

    // Listede olmamalı: önceki haftadan gecikenler, gelecek hafta, tarihsizler, eski biten
    const dislananlar = [
      gorevYap({ id: 'x-eski-gun', gun: g('2026-12-25') }),
      gorevYap({ id: 'x-eski-hafta', hafta: g('2026-12-21') }),
      gorevYap({ id: 'x-eski-teslim', sonTarihMs: istMs('2026-12-27', '18:00') }),
      gorevYap({ id: 'x-gelecek-gun', gun: g('2027-01-04') }),
      gorevYap({ id: 'x-gelecek-hafta', hafta: g('2027-01-04') }),
      gorevYap({ id: 'x-tarihsiz' }),
      gorevYap({ id: 'x-tarihsiz-bitti', yapildiMs: istMs('2026-12-30', '10:00') }),
      gorevYap({
        id: 'x-eski-bitti',
        gun: g('2026-12-20'),
        yapildiMs: istMs('2026-12-27', '10:00'),
      }),
    ]

    const girdi = [
      gelecekGunBuHaftaTeslim,
      cumPlan,
      gunsuzSade,
      gecmisSaliBitti,
      geceTeslim,
      carBugun,
      haftaVeTeslim,
      gecmisBugunBitti,
      pztGeciken,
      pztTeslimGeciken,
      gunsuzGelecekTeslim,
      ...dislananlar,
    ]
    const kopya = [...girdi]

    const sonuc = haftaGorunumu(girdi, bugun, simdi, AYARLAR)

    expect(girdi).toEqual(kopya)
    expect(sonuc.gunler.map((x) => x.gun)).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ])
    expect(sonuc.gunler.map((x) => x.gorevler.map((grv) => grv.id))).toEqual([
      ['b-pzt-geciken', 'a-pzt'],
      ['f-sali-bitti'],
      ['b-gece-teslim', 'a-car', 'e-bugun-bitti'],
      ['b-hafta-teslim'],
      ['a-cum'],
      ['d-gelecek-gun'],
    ])
    expect(sonuc.gunsuz.map((grv) => grv.id)).toEqual(['c-gelecek-teslim', 'c-gunsuz'])
  })

  it('gün içi ve günsüz listelerde bitmemişleri öne alır, sonra mevcut sıralamayı uygular', () => {
    const bitenErken = gorevYap({
      id: 'g-biten',
      gun: bugun,
      sonTarihMs: istMs('2026-12-30', '10:00'),
      yapildiMs: istMs('2026-12-30', '09:00'),
    })
    const sonTarihli = gorevYap({
      id: 'g-teslim',
      gun: bugun,
      sonTarihMs: istMs('2026-12-30', '19:00'),
      olusturulduMs: istMs('2026-12-25', '10:00'),
    })
    const gunPlanB = gorevYap({
      id: 'g-gun-2',
      gun: bugun,
      olusturulduMs: istMs('2026-12-20', '10:00'),
    })
    const gunPlanA = gorevYap({
      id: 'g-gun-1',
      gun: bugun,
      olusturulduMs: istMs('2026-12-20', '10:00'),
    })

    const gunsuzBiten = gorevYap({
      id: 'h-biten',
      hafta: g('2026-12-28'),
      yapildiMs: istMs('2026-12-29', '10:00'),
    })
    const gunsuzYeni = gorevYap({
      id: 'h-yeni',
      hafta: g('2026-12-28'),
      olusturulduMs: istMs('2026-12-26', '10:00'),
    })
    const gunsuzEski = gorevYap({
      id: 'h-eski',
      hafta: g('2026-12-28'),
      olusturulduMs: istMs('2026-12-22', '10:00'),
    })

    const sonuc = haftaGorunumu(
      [bitenErken, gunPlanB, sonTarihli, gunPlanA, gunsuzBiten, gunsuzYeni, gunsuzEski],
      bugun,
      simdi,
      AYARLAR,
    )

    expect(sonuc.gunler).toHaveLength(1)
    expect(sonuc.gunler[0]?.gorevler.map((x) => x.id)).toEqual([
      'g-teslim',
      'g-gun-1',
      'g-gun-2',
      'g-biten',
    ])
    expect(sonuc.gunsuz.map((x) => x.id)).toEqual(['h-eski', 'h-yeni', 'h-biten'])
  })

  it('geçersiz zaman verildiğinde RangeError fırlatır', () => {
    expect(() => haftaGorunumu([], bugun, new Date('invalid'), AYARLAR)).toThrow(RangeError)
  })

  it('değişmez: çok sayıda birleşimde bugun/hafta bölümündeki her görev tam bir kez görünür', () => {
    const senaryolar: { bugun: GunAnahtari; simdi: Date }[] = [
      { bugun: g('2026-12-30'), simdi: istAn('2026-12-30', '15:00') },
      { bugun: g('2026-12-28'), simdi: istAn('2026-12-28', '08:00') },
      { bugun: g('2027-01-03'), simdi: istAn('2027-01-03', '22:00') },
      // Gece taşması: aktif gün Pazar, saat Pazartesi 04:45
      { bugun: g('2026-12-27'), simdi: istAn('2026-12-28', '04:45') },
      // 04:00 öncesi son tarih bugünden önce (mantıksal gün dün)
      { bugun: g('2026-12-28'), simdi: istAn('2026-12-28', '03:00') },
    ]

    const planlar: { gun: GunAnahtari | null; hafta: GunAnahtari | null }[] = [
      { gun: null, hafta: null },
      { gun: g('2026-12-20'), hafta: null },
      { gun: g('2026-12-25'), hafta: null },
      { gun: g('2026-12-27'), hafta: null },
      { gun: g('2026-12-28'), hafta: null },
      { gun: g('2026-12-30'), hafta: null },
      { gun: g('2027-01-02'), hafta: null },
      { gun: g('2027-01-05'), hafta: null },
      { gun: null, hafta: g('2026-12-14') },
      { gun: null, hafta: g('2026-12-21') },
      { gun: null, hafta: g('2026-12-28') },
      { gun: null, hafta: g('2027-01-04') },
    ]

    const sonTarihler: (number | null)[] = [
      null,
      istMs('2026-12-20', '18:00'),
      istMs('2026-12-27', '12:00'),
      istMs('2026-12-28', '03:30'),
      istMs('2026-12-28', '18:00'),
      istMs('2026-12-30', '10:00'),
      istMs('2026-12-30', '20:00'),
      istMs('2026-12-31', '01:00'),
      istMs('2027-01-02', '18:00'),
      istMs('2027-01-06', '18:00'),
    ]

    const yapildiDegerleri: (number | null)[] = [
      null,
      istMs('2026-12-20', '12:00'),
      istMs('2026-12-25', '12:00'),
      istMs('2026-12-28', '04:45'),
      istMs('2026-12-29', '12:00'),
      istMs('2026-12-30', '12:00'),
    ]

    const tumGorevler: Gorev[] = []
    let sayac = 0
    for (const plan of planlar) {
      for (const sonTarihMs of sonTarihler) {
        for (const yapildiMs of yapildiDegerleri) {
          sayac += 1
          tumGorevler.push(
            gorevYap({
              id: `k-${sayac}`,
              gun: plan.gun,
              hafta: plan.hafta,
              sonTarihMs,
              yapildiMs,
              olusturulduMs: istMs('2026-12-10', '10:00') + sayac * 1000,
            }),
          )
        }
      }
    }

    for (const senaryo of senaryolar) {
      const bas = haftaBaslangici(senaryo.bugun)
      const son = haftaSonu(senaryo.bugun)
      const gorunum = haftaGorunumu(tumGorevler, senaryo.bugun, senaryo.simdi, AYARLAR)

      // Günler hafta içinde, artan sırada ve boş değil
      expect(gorunum.gunler.every((satir) => satir.gorevler.length > 0)).toBe(true)
      expect(gorunum.gunler.every((satir) => satir.gun >= bas && satir.gun <= son)).toBe(true)
      expect(
        gorunum.gunler.every((satir, i) => i === 0 || satir.gun > gorunum.gunler[i - 1]!.gun),
      ).toBe(true)

      // Her görev en çok bir kez görünür
      const tumYerlesenler = [
        ...gorunum.gunler.flatMap((satir) => satir.gorevler),
        ...gorunum.gunsuz,
      ]
      const yerHaritasi = new Map<string, GunAnahtari | 'gunsuz'>()
      for (const satir of gorunum.gunler) {
        for (const grv of satir.gorevler) yerHaritasi.set(grv.id, satir.gun)
      }
      for (const grv of gorunum.gunsuz) yerHaritasi.set(grv.id, 'gunsuz')
      expect(yerHaritasi.size).toBe(tumYerlesenler.length)

      // Ana değişmez: bugun veya hafta bölümündeki her görev tam bir kez vardır
      const eksik = tumGorevler.filter((grv) => {
        const bolum = gorevBolumu(grv, senaryo.bugun, senaryo.simdi, AYARLAR)
        return (bolum === 'bugun' || bolum === 'hafta') && !yerHaritasi.has(grv.id)
      })
      expect(eksik).toEqual([])

      // Bu haftanın gecikmiş (geçmiş gün) işi kendi gününde görünür
      const yanlisGeciken = tumGorevler.filter(
        (grv) =>
          grv.yapildiMs === null &&
          grv.gun !== null &&
          grv.gun >= bas &&
          grv.gun < senaryo.bugun &&
          yerHaritasi.get(grv.id) !== grv.gun,
      )
      expect(yanlisGeciken).toEqual([])

      // Önceki haftalardan geciken (planı ve son tarihi önceki haftalarda) işler listede yoktur
      const sizanEskiGeciken = tumGorevler.filter((grv) => {
        if (grv.yapildiMs !== null) return false
        if (gorevBolumu(grv, senaryo.bugun, senaryo.simdi, AYARLAR) !== 'geciken') return false
        const sonTarihGunu =
          grv.sonTarihMs === null
            ? null
            : gunAnahtari(new Date(grv.sonTarihMs), AYARLAR.gunBaslangici, AYARLAR.saatDilimi)
        const hepsiOncekiHafta =
          (grv.gun === null || grv.gun < bas) &&
          (grv.hafta === null || grv.hafta < bas) &&
          (sonTarihGunu === null || sonTarihGunu < bas)
        return hepsiOncekiHafta && yerHaritasi.has(grv.id)
      })
      expect(sizanEskiGeciken).toEqual([])
    }
  })
})

describe('islereGoreGrupla', () => {
  it('boş iş adlarını dışlar, Türkçe gruplar ve en erken oluşturulan yazımı ad seçer', () => {
    const mlGec = gorevYap({
      id: 'ml-2',
      isAdi: ' ml projesi ',
      olusturulduMs: istMs('2026-12-22', '10:00'),
    })
    const mlErken = gorevYap({
      id: 'ml-1',
      isAdi: '  ML Projesi  ',
      olusturulduMs: istMs('2026-12-20', '10:00'),
      yapildiMs: istMs('2026-12-21', '10:00'),
    })
    const istatistik1 = gorevYap({
      id: 'ist-1',
      isAdi: 'İstatistik',
      olusturulduMs: istMs('2026-12-18', '10:00'),
    })
    const istatistik2 = gorevYap({
      id: 'ist-2',
      isAdi: 'istatistik',
      olusturulduMs: istMs('2026-12-19', '10:00'),
    })
    const boss = gorevYap({ id: 'bos-1', isAdi: '' })
    const bosluk = gorevYap({ id: 'bos-2', isAdi: '   ' })

    const girdi = [mlGec, boss, istatistik2, mlErken, bosluk, istatistik1]
    const kopya = [...girdi]
    const gruplar = islereGoreGrupla(girdi, AYARLAR)

    expect(girdi).toEqual(kopya)
    expect(
      gruplar.map((x) => ({ anahtar: x.anahtar, ad: x.ad, biten: x.biten, toplam: x.toplam })),
    ).toEqual([
      { anahtar: 'istatistik', ad: 'İstatistik', biten: 0, toplam: 2 },
      { anahtar: 'ml projesi', ad: 'ML Projesi', biten: 1, toplam: 2 },
    ])
  })

  it('kısımları tarihe göre sıralar, bitenleri yerinde tutar ve tarihsizleri sona koyar', () => {
    const k1Biten = gorevYap({
      id: 'k-1',
      isAdi: 'ML',
      gun: g('2026-12-28'),
      yapildiMs: istMs('2026-12-28', '11:00'),
      olusturulduMs: istMs('2026-12-25', '10:00'),
    })
    const k2Acik = gorevYap({
      id: 'k-2',
      isAdi: 'ML',
      gun: g('2026-12-30'),
      olusturulduMs: istMs('2026-12-20', '10:00'),
    })
    const k3Biten = gorevYap({
      id: 'k-3',
      isAdi: 'ML',
      sonTarihMs: istMs('2026-12-30', '14:00'),
      yapildiMs: istMs('2026-12-29', '10:00'),
      olusturulduMs: istMs('2026-12-21', '10:00'),
    })
    const k4TarihsizBiten = gorevYap({
      id: 'k-4',
      isAdi: 'ML',
      yapildiMs: istMs('2026-12-29', '10:00'),
      olusturulduMs: istMs('2026-12-10', '10:00'),
    })
    const k5TarihsizAcikB = gorevYap({
      id: 'k-5b',
      isAdi: 'ML',
      olusturulduMs: istMs('2026-12-15', '10:00'),
    })
    const k5TarihsizAcikA = gorevYap({
      id: 'k-5a',
      isAdi: 'ML',
      olusturulduMs: istMs('2026-12-15', '10:00'),
    })

    const [grup] = islereGoreGrupla(
      [k5TarihsizAcikB, k2Acik, k4TarihsizBiten, k5TarihsizAcikA, k3Biten, k1Biten],
      AYARLAR,
    )

    expect(grup?.biten).toBe(3)
    expect(grup?.toplam).toBe(6)
    expect(grup?.gorevler.map((x) => x.id)).toEqual(['k-1', 'k-3', 'k-2', 'k-4', 'k-5a', 'k-5b'])
  })

  it('grupları en erken bitmemiş kısma, bitenleri sona ve eşitlikte Türkçe ada göre sıralar', () => {
    const gorevler = [
      // Tamamen bitmiş iki grup (Türkçe sıra: Çizim < Şema)
      gorevYap({
        id: 't-1',
        isAdi: 'Şema',
        gun: g('2026-12-20'),
        yapildiMs: istMs('2026-12-20', '12:00'),
      }),
      gorevYap({
        id: 't-2',
        isAdi: 'Çizim',
        gun: g('2026-12-25'),
        yapildiMs: istMs('2026-12-25', '12:00'),
      }),
      // Bitmemiş kısmı tarihsiz iki grup (Türkçe sıra: Işık < İstatistik)
      gorevYap({ id: 'u-1', isAdi: 'İstatistik' }),
      gorevYap({ id: 'u-2', isAdi: 'Işık' }),
      // Erken bitmiş kısmı var ama en erken bitmemiş kısmı 2 Ocak
      gorevYap({
        id: 'g-1a',
        isAdi: 'Alpha',
        gun: g('2026-12-26'),
        yapildiMs: istMs('2026-12-26', '10:00'),
      }),
      gorevYap({ id: 'g-1b', isAdi: 'Alpha', gun: g('2027-01-02') }),
      // Aynı en erken bitmemiş tarih (2026-12-30): Çevre < Derleme
      gorevYap({ id: 'g-2', isAdi: 'Derleme', gun: g('2026-12-30') }),
      gorevYap({ id: 'g-3', isAdi: 'Çevre', gun: g('2026-12-30') }),
      // En erken bitmemiş kısım: 2026-12-29
      gorevYap({ id: 'g-4', isAdi: 'Zaman', gun: g('2026-12-29') }),
    ]

    const gruplar = islereGoreGrupla(gorevler, AYARLAR)
    expect(gruplar.map((x) => x.ad)).toEqual([
      'Zaman',
      'Çevre',
      'Derleme',
      'Alpha',
      'Işık',
      'İstatistik',
      'Çizim',
      'Şema',
    ])
  })

  it('boş listede boş dizi döndürür', () => {
    expect(islereGoreGrupla([], AYARLAR)).toEqual([])
    expect(islereGoreGrupla([gorevYap({ isAdi: '  ' })], AYARLAR)).toEqual([])
  })
})

describe('gorevOzeti', () => {
  const bugun = g('2026-12-30') // Çarşamba (hafta: 2026-12-28 .. 2027-01-03)
  const simdi = istAn('2026-12-30', '12:00')

  it('boş listede sıfır özet döndürür', () => {
    expect(gorevOzeti([], bugun, simdi, AYARLAR)).toEqual({
      acik: [],
      bugunBiten: 0,
      bugunToplam: 0,
    })
  })

  it('önce gecikenleri sonra bugünün bitmemişlerini gorevleriGrupla sırasıyla listeler', () => {
    const gecikenGec = gorevYap({
      id: 'g-2',
      gun: g('2026-12-29'),
      olusturulduMs: istMs('2026-12-20', '10:00'),
    })
    const gecikenErken = gorevYap({
      id: 'g-1',
      sonTarihMs: istMs('2026-12-28', '18:00'),
      olusturulduMs: istMs('2026-12-21', '10:00'),
    })
    const bugunGun = gorevYap({
      id: 'b-2',
      gun: bugun,
      tekrar: 'gunluk',
      olusturulduMs: istMs('2026-12-20', '10:00'),
    })
    const bugunTeslim = gorevYap({
      id: 'b-1',
      sonTarihMs: istMs('2026-12-30', '16:00'),
      olusturulduMs: istMs('2026-12-25', '10:00'),
    })
    const bugunBiten1 = gorevYap({
      id: 'b-biten-1',
      gun: bugun,
      yapildiMs: istMs('2026-12-30', '09:00'),
    })
    const bugunBitenGecikmis = gorevYap({
      id: 'b-biten-2',
      gun: g('2026-12-25'),
      yapildiMs: istMs('2026-12-30', '11:00'),
    })
    // Özet dışında kalmalı: hafta, sonra, biten
    const haftaGorevi = gorevYap({ id: 'h-1', hafta: g('2026-12-28') })
    const sonraGorevi = gorevYap({ id: 's-1', gun: g('2027-01-06') })
    const eskiBiten = gorevYap({
      id: 'x-1',
      gun: g('2026-12-20'),
      yapildiMs: istMs('2026-12-20', '12:00'),
    })

    const girdi = [
      bugunBiten1,
      bugunGun,
      haftaGorevi,
      gecikenGec,
      sonraGorevi,
      bugunTeslim,
      eskiBiten,
      gecikenErken,
      bugunBitenGecikmis,
    ]
    const kopya = [...girdi]

    const ozet = gorevOzeti(girdi, bugun, simdi, AYARLAR)

    expect(girdi).toEqual(kopya)
    expect(ozet.acik.map((o) => ({ id: o.gorev.id, geciken: o.geciken }))).toEqual([
      { id: 'g-1', geciken: true },
      { id: 'g-2', geciken: true },
      { id: 'b-1', geciken: false },
      { id: 'b-2', geciken: false },
    ])
    expect(ozet.bugunBiten).toBe(2)
    expect(ozet.bugunToplam).toBe(6)
  })

  it('geçersiz zaman verildiğinde RangeError fırlatır', () => {
    expect(() => gorevOzeti([], bugun, new Date('invalid'), AYARLAR)).toThrow(RangeError)
  })
})
