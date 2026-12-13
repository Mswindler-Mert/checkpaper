import type { TempoDurumu } from '@checkpaper/core'

/** "Yolunda mısın" renkleri: kart sol şeridi ve etiket. */
export const TEMPO_STILI: Record<TempoDurumu, { serit: string; etiket: string }> = {
  yolunda: { serit: 'bg-emerald-500', etiket: 'bg-emerald-500/15 text-emerald-300' },
  geride: { serit: 'bg-amber-500', etiket: 'bg-amber-500/15 text-amber-300' },
  yetismez: { serit: 'bg-red-500', etiket: 'bg-red-500/15 text-red-300' },
}
