/**
 * "Gün" kavramının tek kaynağı. Tarih hesabı başka yerde elle yapılmaz (bkz. CLAUDE.md §10).
 *
 * Gün sınırı (`gunBaslangici`, ör. "04:00") gece yarısından sonraki saatleri önceki güne yazar:
 * 03:59'daki oturum dünün, 04:00'teki oturum bugünün sayılır. Hesap duvar saatiyle yapılır
 * (yerel saat ve tarih okunur, takvim günü üzerinden bir gün geri gidilir), böylece yaz saati
 * uygulayan bir saat diliminde de doğru kalır.
 *
 * Bağımlılık yoktur; tarayıcıda, Node'da ve Deno'da (Edge Functions) aynı şekilde çalışır.
 */

export const VARSAYILAN_SAAT_DILIMI = 'Europe/Istanbul'
export const VARSAYILAN_GUN_BASLANGICI = '04:00'

/** Veritabanıyla aynı sınır: gün başlangıcı 00:00 ile 11:59 arasında olmalı. */
const EN_GEC_GUN_BASLANGICI_DK = 12 * 60

const SAAT_DAKIKA = /^([01]\d|2[0-3]):([0-5]\d)$/

/** "HH:MM" biçimindeki gün başlangıcını gece yarısından itibaren dakikaya çevirir. */
export function gunBaslangiciDakika(gunBaslangici: string): number {
  const eslesme = SAAT_DAKIKA.exec(gunBaslangici)
  if (!eslesme) {
    throw new RangeError(`Gün başlangıcı "HH:MM" biçiminde olmalı: "${gunBaslangici}"`)
  }
  const dakika = Number(eslesme[1]) * 60 + Number(eslesme[2])
  if (dakika >= EN_GEC_GUN_BASLANGICI_DK) {
    throw new RangeError(`Gün başlangıcı 12:00'den önce olmalı: "${gunBaslangici}"`)
  }
  return dakika
}

interface YerelParcalar {
  yil: number
  ay: number
  gun: number
  dakika: number
}

/** Önbellekte tutulan en fazla biçimleyici sayısı; dolunca en uzun süredir kullanılmayan çıkar. */
export const BICIMLEYICI_ONBELLEK_SINIRI = 16

const bicimleyiciler = new Map<string, Intl.DateTimeFormat>()

/** Yalnızca testler için: önbellekteki biçimleyici sayısı. */
export function bicimleyiciOnbellekBoyutu(): number {
  return bicimleyiciler.size
}

function bicimleyici(saatDilimi: string): Intl.DateTimeFormat {
  let b = bicimleyiciler.get(saatDilimi)
  if (b) {
    // Map ekleme sırasını korur: sona taşımak "en son kullanılan" demek.
    bicimleyiciler.delete(saatDilimi)
  } else {
    b = new Intl.DateTimeFormat('en-US', {
      timeZone: saatDilimi,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hourCycle: 'h23',
    })
    if (bicimleyiciler.size >= BICIMLEYICI_ONBELLEK_SINIRI) {
      const enEski = bicimleyiciler.keys().next()
      if (!enEski.done) bicimleyiciler.delete(enEski.value)
    }
  }
  bicimleyiciler.set(saatDilimi, b)
  return b
}

function yerelParcalar(zaman: Date, saatDilimi: string): YerelParcalar {
  const sayilar: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {}
  for (const parca of bicimleyici(saatDilimi).formatToParts(zaman)) {
    if (parca.type !== 'literal') sayilar[parca.type] = Number(parca.value)
  }
  const { year, month, day, hour, minute } = sayilar
  if (
    year === undefined ||
    month === undefined ||
    day === undefined ||
    hour === undefined ||
    minute === undefined
  ) {
    throw new Error(`Yerel saat okunamadı (saat dilimi: ${saatDilimi})`)
  }
  return { yil: year, ay: month, gun: day, dakika: hour * 60 + minute }
}

function ikiHane(sayi: number): string {
  return String(sayi).padStart(2, '0')
}

/**
 * Bir anın hangi güne ait olduğunu `YYYY-MM-DD` olarak döndürür.
 *
 * @param zaman          Ölçülen an (ör. oturumun başlangıcı).
 * @param gunBaslangici  "HH:MM", 00:00 ile 11:59 arası (ayarlardaki `gun_baslangici`).
 * @param saatDilimi     IANA saat dilimi; varsayılan Europe/Istanbul.
 */
export function gunAnahtari(
  zaman: Date,
  gunBaslangici: string,
  saatDilimi: string = VARSAYILAN_SAAT_DILIMI,
): string {
  if (Number.isNaN(zaman.getTime())) {
    throw new RangeError('Geçersiz zaman')
  }
  const sinirDk = gunBaslangiciDakika(gunBaslangici)
  const { yil, ay, gun, dakika } = yerelParcalar(zaman, saatDilimi)

  // Takvim günü UTC üzerinden ilerletilir: saat dilimi ve yaz saati burada artık rol oynamaz.
  const takvim = new Date(Date.UTC(yil, ay - 1, gun))
  if (dakika < sinirDk) {
    takvim.setUTCDate(takvim.getUTCDate() - 1)
  }
  return `${takvim.getUTCFullYear()}-${ikiHane(takvim.getUTCMonth() + 1)}-${ikiHane(takvim.getUTCDate())}`
}
