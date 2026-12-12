import { gunAnahtari, VARSAYILAN_GUN_BASLANGICI } from '@checkpaper/core'
import type { Session } from '@supabase/supabase-js'
import { useEffect, useState, type FormEvent } from 'react'

import { supabase } from './supabase.ts'

type BaglantiDurumu =
  { tur: 'bekliyor' } | { tur: 'tamam'; hedefSayisi: number } | { tur: 'hata'; mesaj: string }

export function App() {
  const [bugun] = useState(() => gunAnahtari(new Date(), VARSAYILAN_GUN_BASLANGICI))

  return (
    <main className="mx-auto flex min-h-svh max-w-md flex-col justify-center gap-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Checkpaper</h1>
        <p className="text-sm text-zinc-400">Bugün: {bugun}</p>
      </header>
      {supabase ? (
        <Oturum />
      ) : (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-200">
          Supabase ayarı eksik. <code>.env.example</code> dosyasını <code>.env.local</code> olarak
          kopyalayıp URL ve publishable key değerlerini gir.
        </p>
      )}
    </main>
  )
}

function Oturum() {
  const [oturum, setOturum] = useState<Session | null>(null)
  const [yukleniyor, setYukleniyor] = useState(true)

  useEffect(() => {
    if (!supabase) return
    void supabase.auth.getSession().then(({ data }) => {
      setOturum(data.session)
      setYukleniyor(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_olay, yeni) => setOturum(yeni))
    return () => data.subscription.unsubscribe()
  }, [])

  if (yukleniyor) return <p className="text-sm text-zinc-400">Yükleniyor…</p>
  return oturum ? <GirisYapildi oturum={oturum} /> : <GirisFormu />
}

function GirisFormu() {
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
    <form onSubmit={girisYap} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        E-posta
        <input
          type="email"
          autoComplete="email"
          required
          value={eposta}
          onChange={(o) => setEposta(o.target.value)}
          className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-base"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Şifre
        <input
          type="password"
          autoComplete="current-password"
          required
          value={sifre}
          onChange={(o) => setSifre(o.target.value)}
          className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-base"
        />
      </label>
      {hata && <p className="text-sm text-red-400">{hata}</p>}
      <button
        type="submit"
        disabled={gonderiliyor}
        className="rounded-md bg-emerald-500 px-3 py-2 font-medium text-zinc-950 disabled:opacity-50"
      >
        {gonderiliyor ? 'Giriş yapılıyor…' : 'Giriş yap'}
      </button>
      <p className="text-xs text-zinc-500">Heatmap bulut hesabınla giriş yapabilirsin.</p>
    </form>
  )
}

function GirisYapildi({ oturum }: { oturum: Session }) {
  const [baglanti, setBaglanti] = useState<BaglantiDurumu>({ tur: 'bekliyor' })

  useEffect(() => {
    if (!supabase) return
    // Şema erişim testi: RLS altında yalnızca kendi hedeflerin sayılır.
    void supabase
      .from('goals')
      .select('id', { count: 'exact', head: true })
      .then(({ count, error }) =>
        setBaglanti(
          error ? { tur: 'hata', mesaj: error.message } : { tur: 'tamam', hedefSayisi: count ?? 0 },
        ),
      )
  }, [])

  return (
    <section className="flex flex-col gap-3">
      <p>
        Giriş yapıldı: <span className="font-medium">{oturum.user.email}</span>
      </p>
      <p className="text-sm text-zinc-400">
        {baglanti.tur === 'bekliyor' && 'Veritabanı bağlantısı deneniyor…'}
        {baglanti.tur === 'tamam' &&
          `checkpaper şeması erişilebilir (${baglanti.hedefSayisi} hedef).`}
        {baglanti.tur === 'hata' && (
          <span className="text-red-400">Veritabanına erişilemedi: {baglanti.mesaj}</span>
        )}
      </p>
      <button
        type="button"
        onClick={() => void supabase?.auth.signOut()}
        className="self-start rounded-md border border-zinc-700 px-3 py-2 text-sm"
      >
        Çıkış yap
      </button>
    </section>
  )
}
