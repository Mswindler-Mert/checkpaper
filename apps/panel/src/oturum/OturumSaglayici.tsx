import type { Session } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { supabase } from '../supabase.ts'
import { GirisFormu } from './GirisFormu.tsx'
import { OturumBaglami } from './oturumBaglami.ts'

export function OturumSaglayici({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [oturum, setOturum] = useState<Session | null>(null)
  const [yukleniyor, setYukleniyor] = useState(true)
  const oncekiKullaniciId = useRef<string | null>(null)

  useEffect(() => {
    if (!supabase) return

    void supabase.auth.getSession().then(({ data }) => {
      oncekiKullaniciId.current = data.session?.user.id ?? null
      setOturum(data.session)
      setYukleniyor(false)
    })

    const { data } = supabase.auth.onAuthStateChange((_olay, yeniOturum) => {
      const yeniId = yeniOturum?.user.id ?? null
      if (oncekiKullaniciId.current !== yeniId) {
        queryClient.clear()
        oncekiKullaniciId.current = yeniId
      }
      setOturum(yeniOturum)
      setYukleniyor(false)
    })

    return () => data.subscription.unsubscribe()
  }, [queryClient])

  async function cikisYap() {
    queryClient.clear()
    await supabase?.auth.signOut()
  }

  if (yukleniyor) {
    return (
      <main className="mx-auto flex min-h-svh max-w-md items-center justify-center p-6">
        <p className="text-sm text-zinc-400">Oturum kontrol ediliyor…</p>
      </main>
    )
  }

  if (!oturum) {
    return <GirisFormu />
  }

  return <OturumBaglami.Provider value={{ oturum, cikisYap }}>{children}</OturumBaglami.Provider>
}
