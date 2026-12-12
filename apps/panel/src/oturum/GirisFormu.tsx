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
        <p className="mt-1 text-sm text-zinc-400">Günlük ve haftalık hedef yönetim paneli</p>
      </header>

      <form
        onSubmit={girisYap}
        className="flex flex-col gap-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5"
      >
        <label className="flex flex-col gap-1.5 text-sm text-zinc-200">
          E-posta
          <input
            type="email"
            autoComplete="email"
            required
            value={eposta}
            onChange={(o) => setEposta(o.target.value)}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100 outline-none focus:border-emerald-500"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm text-zinc-200">
          Şifre
          <input
            type="password"
            autoComplete="current-password"
            required
            value={sifre}
            onChange={(o) => setSifre(o.target.value)}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-base text-zinc-100 outline-none focus:border-emerald-500"
          />
        </label>
        {hata && (
          <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {hata}
          </p>
        )}
        <button
          type="submit"
          disabled={gonderiliyor}
          className="rounded-lg bg-emerald-500 px-4 py-2.5 font-medium text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
        >
          {gonderiliyor ? 'Giriş yapılıyor…' : 'Giriş yap'}
        </button>
        <p className="text-xs text-zinc-500">Heatmap bulut hesabınla giriş yapabilirsin.</p>
      </form>
    </main>
  )
}
