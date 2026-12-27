export type AciklamaBlogu =
  | { tip: 'paragraf'; metin: string }
  | { tip: 'liste'; maddeler: string[] }
  | { tip: 'tablo'; basliklar: string[]; satirlar: string[][] }

function tabloSatiriMi(satir: string): boolean {
  return satir.includes('\t')
}

function listeSatiriMi(satir: string): boolean {
  const kirpilmis = satir.trimStart()
  return kirpilmis.startsWith('- ') || kirpilmis.startsWith('* ') || kirpilmis.startsWith('• ')
}

function listeMaddesiCikar(satir: string): string {
  return satir.trimStart().slice(2).trim()
}

function hucreleriAyir(satir: string): string[] {
  return satir.split('\t').map((hucre) => hucre.trim())
}

function satirlariEsitle(satir: string[], sutunSayisi: number): string[] {
  if (satir.length >= sutunSayisi) return satir
  return [...satir, ...Array<string>(sutunSayisi - satir.length).fill('')]
}

/**
 * Görev açıklamasını düz metin bloklarına (paragraf, liste, sekmeli tablo) ayırır.
 * HTML yorumlamaz; tek satır sonlarını paragraf içinde korur.
 */
export function aciklamaBloklari(metin: string): AciklamaBlogu[] {
  if (!metin) return []

  const satirlar = metin.replace(/\r\n?/g, '\n').split('\n')
  const bloklar: AciklamaBlogu[] = []
  let i = 0

  while (i < satirlar.length) {
    const satir = satirlar[i] ?? ''

    if (satir.trim() === '') {
      i += 1
      continue
    }

    // Sekme içeren art arda en az 2 satır tablo oluşturur.
    if (tabloSatiriMi(satir) && i + 1 < satirlar.length && tabloSatiriMi(satirlar[i + 1] ?? '')) {
      const hamSatirlar: string[][] = []
      while (i < satirlar.length && tabloSatiriMi(satirlar[i] ?? '')) {
        hamSatirlar.push(hucreleriAyir(satirlar[i] ?? ''))
        i += 1
      }
      const sutunSayisi = hamSatirlar.reduce((enBuyuk, s) => Math.max(enBuyuk, s.length), 0)
      const [ilkSatir = [], ...govde] = hamSatirlar
      bloklar.push({
        tip: 'tablo',
        basliklar: satirlariEsitle(ilkSatir, sutunSayisi),
        satirlar: govde.map((s) => satirlariEsitle(s, sutunSayisi)),
      })
      continue
    }

    if (listeSatiriMi(satir)) {
      const maddeler: string[] = []
      while (i < satirlar.length && listeSatiriMi(satirlar[i] ?? '')) {
        maddeler.push(listeMaddesiCikar(satirlar[i] ?? ''))
        i += 1
      }
      bloklar.push({ tip: 'liste', maddeler })
      continue
    }

    const paragrafSatirlari: string[] = []
    while (i < satirlar.length) {
      const aday = satirlar[i] ?? ''
      if (aday.trim() === '' || listeSatiriMi(aday)) break
      if (tabloSatiriMi(aday) && i + 1 < satirlar.length && tabloSatiriMi(satirlar[i + 1] ?? '')) {
        break
      }
      paragrafSatirlari.push(aday)
      i += 1
    }
    bloklar.push({ tip: 'paragraf', metin: paragrafSatirlari.join('\n') })
  }

  return bloklar
}
