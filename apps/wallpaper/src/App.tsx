import { gunAnahtari, VARSAYILAN_GUN_BASLANGICI } from '@checkpaper/core'
import { useEffect, useState } from 'react'

import { cihazAnahtariDinle, cihazAnahtariVarMi } from './lively.ts'

/** M0 yer tutucusu: Lively'de açıldığını ve ayar menüsünün çalıştığını gösterir. Veri M1'de. */
export function App() {
  const [simdi, setSimdi] = useState(() => new Date())
  const [anahtarVar, setAnahtarVar] = useState(cihazAnahtariVarMi)

  useEffect(() => {
    const zamanlayici = window.setInterval(() => setSimdi(new Date()), 30_000)
    return () => window.clearInterval(zamanlayici)
  }, [])

  useEffect(() => cihazAnahtariDinle(setAnahtarVar), [])

  return (
    <main className="flex h-svh items-end justify-end p-10">
      <section className="w-80 rounded-2xl border border-white/10 bg-black/40 p-5 backdrop-blur">
        <h1 className="text-lg font-semibold">Checkpaper</h1>
        <p className="text-sm text-zinc-400">
          {simdi.toLocaleTimeString('tr-TR', {
            timeZone: 'Europe/Istanbul',
            hour: '2-digit',
            minute: '2-digit',
          })}{' '}
          · {gunAnahtari(simdi, VARSAYILAN_GUN_BASLANGICI)}
        </p>
        <p className="mt-3 text-xs text-zinc-500">
          {anahtarVar
            ? 'Cihaz anahtarı girildi. Hedefler M1 ile gelecek.'
            : "Cihaz anahtarı yok: Lively'de Customise menüsünden gir."}
        </p>
      </section>
    </main>
  )
}
