import type { TempoDurumu } from '@checkpaper/core'

/** "Yolunda mısın" renkleri: kartın sol şeridi, etiket yazısı ve çubuk işareti. */
export const TEMPO_STILI: Record<TempoDurumu, { serit: string; yazi: string }> = {
  yolunda: { serit: 'bg-emerald-400', yazi: 'text-emerald-300' },
  geride: { serit: 'bg-amber-400', yazi: 'text-amber-300' },
  yetismez: { serit: 'bg-red-400', yazi: 'text-red-300' },
}
