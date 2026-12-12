import { durumOzeti, type DurumOzeti, type Girdi } from '@checkpaper/core'
import { useMemo } from 'react'

export function useDurumOzeti(girdi: Girdi, simdi: Date): DurumOzeti {
  return useMemo(() => durumOzeti(girdi, simdi), [girdi, simdi])
}
