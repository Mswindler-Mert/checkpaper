import { onlineManager, useQueryClient } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'

import { SORGU_ANAHTARLARI } from '../db/sorgular.ts'

const SAAT = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

const dinle = (d: () => void) => onlineManager.subscribe(d)

/** İnternet yokken verinin ne zamandan kaldığını söyler. */
export function CevrimdisiSeridi() {
  const cevrimici = useSyncExternalStore(dinle, () => onlineManager.isOnline())
  const sonVeriMs = useQueryClient().getQueryState(SORGU_ANAHTARLARI.hedefler)?.dataUpdatedAt ?? 0
  if (cevrimici) return null
  return (
    <p role="status" className="mb-4 rounded-xl bg-gece-800 px-4 py-3 font-semibold">
      İnternet yok.{sonVeriMs > 0 && ` Gördüğün veri ${SAAT.format(sonVeriMs)} tarihinden.`}{' '}
      <span className="font-medium text-gece-300">
        Değişiklikler bağlantı gelince yazılır, o zamana kadar sayfayı kapatma.
      </span>
    </p>
  )
}
