import { describe, expect, it } from 'vitest'

import {
  gecikmeNedeni,
  gorevBolumu,
  gorevDogrula,
  gorevleriGrupla,
  isAnahtari,
  isIlerlemeleri,
  kalanDakika,
  sonTarihCoz,
  sonTarihYap,
  type Gorev,
  type GorevAyarlari,
  type GorevGirdisi,
} from './gorev.ts'
import { gunAnahtari, gunAnahtariYap, type GunAnahtari } from './gun.ts'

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
    gun: null,
    hafta: null,
    sonTarihMs: null,
    tahminiDk: null,
    zorluk: null,
    yapildiMs: null,
    olusturulduMs: istMs('2026-12-20', '10:00'),
    ...alanlar,
  }
}

function girdiYap(alanlar: Partial<GorevGirdisi> = {}): GorevGirdisi {
  return {
    baslik: 'Veri temizle',
    isAdi: 'ML projesi',
    gun: null,
    hafta: null,
    sonTarihMs: null,
    tahminiDk: null,
    zorluk: null,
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

  it('başlık ve iş adı sınırlarını denetler', () => {
    expect(gorevDogrula(girdiYap({ baslik: '' }))).not.toBeNull()
    expect(gorevDogrula(girdiYap({ baslik: '   ' }))).not.toBeNull()
    expect(gorevDogrula(girdiYap({ baslik: 'a'.repeat(121) }))).not.toBeNull()
    expect(gorevDogrula(girdiYap({ isAdi: 'b'.repeat(61) }))).not.toBeNull()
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
