// Android yardimcinin veri gonderim ucu. Cihaz anahtari (x-checkpaper-anahtar) dogrulanir; oturumlar
// ve Health Connect gunluk toplamlari yalnizca o cihazin sahibi adina yazilir. Dogrulama + yazma tek SQL
// fonksiyonundadir (checkpaper.android_oturum_yaz / android_metrik_yaz); user_id TypeScript'e hic cikmaz.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0'

import { GecersizVeriHatasi, cihazIstegiIsle } from './handler.ts'

// Supabase bu iki degiskeni Edge Functions'a otomatik verir.
const url = Deno.env.get('SUPABASE_URL')
const servisAnahtari = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

const istemci =
  url && servisAnahtari
    ? createClient(url, servisAnahtari, {
        db: { schema: 'checkpaper' },
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null

/** SQLSTATE 22xxx (veri) ve 23xxx (kisit) istemci hatasidir; gerisi sunucu hatasidir. */
function hataCevir(hata: { message: string; code?: string }): Error {
  const kod = hata.code ?? ''
  if (kod.startsWith('22') || kod.startsWith('23')) return new GecersizVeriHatasi(hata.message)
  return new Error(hata.message)
}

async function rpcCagir(ad: string, parametreler: Record<string, unknown>): Promise<number | null> {
  if (!istemci) throw new Error('Supabase ortam degiskenleri eksik')
  const { data, error } = await istemci.rpc(ad, parametreler)
  if (error) throw hataCevir(error)
  return typeof data === 'number' ? data : null
}

Deno.serve((istek) =>
  cihazIstegiIsle(istek, {
    oturumYaz: (anahtar, oturumlar) =>
      rpcCagir('android_oturum_yaz', { p_anahtar: anahtar, p_oturumlar: oturumlar }),
    metrikYaz: (anahtar, satirlar) =>
      rpcCagir('android_metrik_yaz', { p_anahtar: anahtar, p_satirlar: satirlar }),
    isaretYaz: (anahtar, isaretler) =>
      rpcCagir('android_isaret_yaz', { p_anahtar: anahtar, p_isaretler: isaretler }),
    simdi: () => new Date(),
    log: (mesaj) => console.log(`cihaz ${mesaj}`),
  }),
)
