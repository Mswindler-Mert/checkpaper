import type { TempoDurumu } from '@checkpaper/core'

/** "Yolunda mısın" renkleri: kart sol şeridi ve etiket. */
export const TEMPO_STILI: Record<TempoDurumu, { serit: string; etiket: string }> = {
  yolunda: { serit: 'bg-yesil-500', etiket: 'bg-yesil-500/25 text-yesil-300' },
  geride: { serit: 'bg-bronz-500', etiket: 'bg-bronz-500/15 text-bronz-300' },
  yetismez: { serit: 'bg-mercan-500', etiket: 'bg-mercan-500/15 text-mercan-300' },
}
