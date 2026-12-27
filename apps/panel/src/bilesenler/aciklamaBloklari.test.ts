import { describe, expect, it } from 'vitest'

import { aciklamaBloklari } from './aciklamaBloklari.ts'

describe('aciklamaBloklari', () => {
  it('boş veya yalnızca boşluk içeren metinler için boş dizi döndürür', () => {
    expect(aciklamaBloklari('')).toEqual([])
    expect(aciklamaBloklari('   \n\n\t  ')).toEqual([])
  })

  it('CRLF satır sonlarını normalize eder ve tek satır sonlarını korur', () => {
    const bloklar = aciklamaBloklari('Birinci satır\r\nİkinci satır\r\n\r\nYeni paragraf')
    expect(bloklar).toEqual([
      { tip: 'paragraf', metin: 'Birinci satır\nİkinci satır' },
      { tip: 'paragraf', metin: 'Yeni paragraf' },
    ])
  })

  it('tek sekmeli satırı tablo değil paragraf olarak bırakır', () => {
    const bloklar = aciklamaBloklari('Anahtar\tDeğer\nNormal satır')
    expect(bloklar).toEqual([{ tip: 'paragraf', metin: 'Anahtar\tDeğer\nNormal satır' }])
  })

  it('sekme içeren art arda en az 2 satırı tablo yapar, hücreleri kırpar ve eksiği boş bırakır', () => {
    const bloklar = aciklamaBloklari(' Ad \t Puan \t Not \r\n Ali \t 90 \r\n Veli \t 85 \t İyi ')
    expect(bloklar).toEqual([
      {
        tip: 'tablo',
        basliklar: ['Ad', 'Puan', 'Not'],
        satirlar: [
          ['Ali', '90', ''],
          ['Veli', '85', 'İyi'],
        ],
      },
    ])
  })

  it('farklı madde işaretleriyle başlayan art arda satırları liste yapar', () => {
    const bloklar = aciklamaBloklari('- Birinci\n* İkinci\n• Üçüncü')
    expect(bloklar).toEqual([{ tip: 'liste', maddeler: ['Birinci', 'İkinci', 'Üçüncü'] }])
  })

  it('karışık içerikte paragraf, liste ve tabloyu ayırır, HTML metnini düz bırakır', () => {
    const metin = [
      '<b>Özet</b>',
      'İkinci satır',
      '- İlk madde',
      '- İkinci madde',
      'A\tB',
      '1\t2',
      '',
      'Son\tnot',
    ].join('\n')

    expect(aciklamaBloklari(metin)).toEqual([
      { tip: 'paragraf', metin: '<b>Özet</b>\nİkinci satır' },
      { tip: 'liste', maddeler: ['İlk madde', 'İkinci madde'] },
      { tip: 'tablo', basliklar: ['A', 'B'], satirlar: [['1', '2']] },
      { tip: 'paragraf', metin: 'Son\tnot' },
    ])
  })
})
