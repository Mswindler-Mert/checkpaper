import { sonTarihCoz, type Ders, type DersTemposu, type KonuDurumu } from '@checkpaper/core'

import { tarihMetni } from './gorevMetni.ts'

export const KONU_DURUMU_ETIKETLERI: Readonly<Record<KonuDurumu, string>> = {
  baslamadi: 'Başlamadı',
  anlatildi: 'Anlatıldı',
  bitti: 'Bitti',
}

export const DERS_TEMPOSU_ETIKETLERI: Readonly<Record<DersTemposu, string>> = {
  yetisiyor: 'Yetişiyor',
  sikisik: 'Sıkışık',
  yetismiyor: 'Yetişmiyor',
}

/** "4 Oca Pzt 13:00 sınav" ya da "Tarih belli değil". */
export function dersTarihMetni(ders: Pick<Ders, 'tarihMs' | 'tur'>, saatDilimi: string): string {
  if (ders.tarihMs === null) return 'Tarih belli değil'
  const { tarih, saat } = sonTarihCoz(ders.tarihMs, saatDilimi)
  return `${tarihMetni(tarih)} ${saat} ${ders.tur === 'sinav' ? 'sınav' : 'teslim'}`
}

export function kalanGunMetni(kalanGun: number | null): string | null {
  if (kalanGun === null || kalanGun < 0) return null
  if (kalanGun === 0) return 'bugün'
  return kalanGun === 1 ? 'yarın' : `${kalanGun} gün`
}
