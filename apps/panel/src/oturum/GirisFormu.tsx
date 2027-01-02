import { useState, type FormEvent } from 'react'

import { supabase } from '../supabase.ts'

export function GirisFormu() {
  const [eposta, setEposta] = useState('')
  const [sifre, setSifre] = useState('')
  const [hata, setHata] = useState<string | null>(null)
  const [gonderiliyor, setGonderiliyor] = useState(false)

  async function girisYap(olay: FormEvent<HTMLFormElement>) {
    olay.preventDefault()
    if (!supabase) return
    setGonderiliyor(true)
    setHata(null)
    const { error } = await supabase.auth.signInWithPassword({
      email: eposta.trim(),
      password: sifre,
    })
    setGonderiliyor(false)
    if (error) {
      setHata(
        error.message.toLowerCase().includes('invalid login credentials')
          ? 'E-posta veya şifre hatalı.'
          : `Giriş yapılamadı: ${error.message}`,
      )
    }
  }

  return (
    <main className="mx-auto flex min-h-svh max-w-md flex-col justify-center gap-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Checkpaper</h1>
        <p className="mt-1 text-sm text-gece-400">Günlük ve haftalık hedef yönetim paneli</p>
      </header>

      <form
        onSubmit={girisYap}
        className="flex flex-col gap-4 rounded-xl border border-gece-800 bg-gece-900 p-5"
      >
        <label className="flex flex-col gap-1.5 text-sm text-gece-200">
          E-posta
          <input
            type="email"
            autoComplete="email"
            required
            value={eposta}
            onChange={(o) => setEposta(o.target.value)}
            className="rounded-lg border border-gece-700 bg-gece-950 px-3 py-2 text-base text-gece-100 outline-none focus:border-isik-500"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm text-gece-200">
          Şifre
          <input
            type="password"
            autoComplete="current-password"
            required
            value={sifre}
            onChange={(o) => setSifre(o.target.value)}
            className="rounded-lg border border-gece-700 bg-gece-950 px-3 py-2 text-base text-gece-100 outline-none focus:border-isik-500"
          />
        </label>
        {hata && (
          <p className="rounded-lg border border-mercan-500/30 bg-mercan-500/10 px-3 py-2 text-sm text-mercan-300">
            {hata}
          </p>
        )}
        <button type="submit" disabled={gonderiliyor} className="dugme-isik rounded-lg px-4 py-2.5">
          {gonderiliyor ? 'Giriş yapılıyor…' : 'Giriş yap'}
        </button>
        <p className="text-xs text-gece-500">Heatmap bulut hesabınla giriş yapabilirsin.</p>
      </form>
    </main>
  )
}
