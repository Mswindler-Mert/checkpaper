import type { Session } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'

export interface OturumBaglamDegeri {
  oturum: Session
  cikisYap: () => Promise<void>
}

export const OturumBaglami = createContext<OturumBaglamDegeri | null>(null)

export function useOturum(): OturumBaglamDegeri {
  const deger = useContext(OturumBaglami)
  if (!deger) {
    throw new Error('useOturum yalnızca OturumSaglayici içinde kullanılabilir.')
  }
  return deger
}
