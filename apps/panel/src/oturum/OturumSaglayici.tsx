import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js'
import { hydrate, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { onbellegeYaz, onbellekOku, onbellekSil, type Kullanici } from '../db/onbellek.ts'
import { geriAlDeposu } from '../kancalar/geriAlDeposu.ts'
import { DEMO, supabase } from '../supabase.ts'
import { oturumuGuvenliKapat } from './cikis.ts'
import { GirisFormu } from './GirisFormu.tsx'
import { OturumBaglami } from './oturumBaglami.ts'

/** Ağ varmış gibi görünüp cevap gelmiyorsa (kafe girişi, asansör) son veriye geçmeden beklenen süre. */
const AG_BEKLEME_MS = 3_000

const kullanicisi = (oturum: Session): Kullanici => ({
  id: oturum.user.id,
  email: oturum.user.email ?? '',
})

export function OturumSaglayici({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  /** `undefined`: henüz belli değil, `null`: giriş gerekiyor. */
  const [kullanici, setKullanici] = useState<Kullanici | null | undefined>(undefined)
  const kontrolRef = useRef<{
    yazmayiDurdur: () => void
    kapat: () => Promise<void>
  }>({
    yazmayiDurdur: () => {},
    kapat: async () => {
      geriAlDeposu.sifirla()
      queryClient.clear()
      await onbellekSil()
      setKullanici(null)
    },
  })

  useEffect(() => {
    if (!supabase) return
    const { auth } = supabase
    let bitti = false
    let acilan: string | null = null
    let yazmayiBirak: (() => void) | undefined
    let bekleme: number | undefined

    function yazmayiDurdur() {
      yazmayiBirak?.()
      yazmayiBirak = undefined
    }

    function ac(yeni: Kullanici) {
      if (bitti || acilan === yeni.id) return
      if (acilan !== null) {
        geriAlDeposu.sifirla()
        queryClient.clear()
      }
      acilan = yeni.id
      yazmayiDurdur()
      if (!DEMO) yazmayiBirak = onbellegeYaz(queryClient, yeni)
      setKullanici(yeni)
    }

    function kapat(): Promise<void> {
      if (bitti) return Promise.resolve()
      acilan = null
      yazmayiDurdur()
      geriAlDeposu.sifirla()
      queryClient.clear()
      setKullanici(null)
      return onbellekSil()
    }

    kontrolRef.current = { yazmayiDurdur, kapat }

    async function basla() {
      const kayit = DEMO ? null : await onbellekOku()
      if (bitti) return
      const sonVeriyleAc = () => {
        if (!kayit || acilan !== null) return
        hydrate(queryClient, kayit.durum)
        ac(kayit.kullanici)
      }
      // Süresi dolmuş oturum internetsiz yenilenemez; hesap aynı kaldığı sürece son veri gösterilir.
      if (!navigator.onLine) sonVeriyleAc()
      else bekleme = window.setTimeout(sonVeriyleAc, AG_BEKLEME_MS)

      const { data, error } = await auth.getSession()
      window.clearTimeout(bekleme)
      if (data.session) {
        const giren = kullanicisi(data.session)
        if (kayit?.kullanici.id === giren.id) sonVeriyleAc()
        else if (kayit) await onbellekSil()
        ac(giren)
      } else if (error && isAuthRetryableFetchError(error) && kayit) {
        sonVeriyleAc()
      } else {
        void kapat()
      }
    }
    void basla()

    // Açılıştaki karar `basla`da; burada yalnız sonradan giren, yenilenen ve çıkan oturum izlenir.
    const { data } = auth.onAuthStateChange((olay, oturum) => {
      if (olay === 'INITIAL_SESSION') return
      if (oturum) ac(kullanicisi(oturum))
      else if (olay === 'SIGNED_OUT') void kapat()
    })

    return () => {
      bitti = true
      window.clearTimeout(bekleme)
      yazmayiDurdur()
      data.subscription.unsubscribe()
    }
  }, [queryClient])

  async function cikisYap() {
    if (!supabase) return
    const { auth } = supabase
    await oturumuGuvenliKapat({
      bekleyeniBitir: () => geriAlDeposu.bitir(),
      yazmayiDurdur: () => kontrolRef.current.yazmayiDurdur(),
      oturumuKapat: (secenek) => (secenek ? auth.signOut(secenek) : auth.signOut()),
      temizle: () => kontrolRef.current.kapat(),
    })
  }

  if (kullanici === undefined) {
    return (
      <main className="mx-auto flex min-h-svh max-w-md items-center justify-center p-6">
        <p className="text-sm text-gece-400">Oturum kontrol ediliyor…</p>
      </main>
    )
  }

  if (kullanici === null) {
    return <GirisFormu />
  }

  return <OturumBaglami.Provider value={{ kullanici, cikisYap }}>{children}</OturumBaglami.Provider>
}
