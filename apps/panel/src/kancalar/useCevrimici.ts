import { onlineManager } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'

const dinle = (d: () => void) => onlineManager.subscribe(d)
const oku = () => onlineManager.isOnline()

export function useCevrimici(): boolean {
  return useSyncExternalStore(dinle, oku, oku)
}
