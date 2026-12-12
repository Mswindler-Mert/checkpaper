export type KilometreUnvani =
  'Başlangıç' | 'Haftalık Zincir' | 'Gümüş Zincir' | 'Altın Zincir' | 'Efsane Zincir'

export interface KilometreTasi {
  unvan: KilometreUnvani
  sonraki: number
}

/**
 * Zincir uzunluğuna göre kilometre taşı unvanını ve sıradaki hedef günü döndürür.
 * 365 gün ve sonrasında sıradaki hedef 365'in katları (730, 1095...) olarak ilerler (K11).
 */
export function kilometreTasi(uzunluk: number): KilometreTasi {
  const gun = Math.max(0, Math.trunc(uzunluk))
  if (gun < 7) return { unvan: 'Başlangıç', sonraki: 7 }
  if (gun < 14) return { unvan: 'Haftalık Zincir', sonraki: 14 }
  if (gun < 30) return { unvan: 'Gümüş Zincir', sonraki: 30 }
  if (gun < 60) return { unvan: 'Altın Zincir', sonraki: 60 }
  if (gun < 100) return { unvan: 'Efsane Zincir', sonraki: 100 }
  if (gun < 365) return { unvan: 'Efsane Zincir', sonraki: 365 }
  return {
    unvan: 'Efsane Zincir',
    sonraki: (Math.floor(gun / 365) + 1) * 365,
  }
}
