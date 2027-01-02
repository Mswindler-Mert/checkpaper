import { createContext, useContext } from 'react'

import type { Kullanici } from '../db/onbellek.ts'

export interface OturumBaglamDegeri {
  kullanici: Kullanici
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
