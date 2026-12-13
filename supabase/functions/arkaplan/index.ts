// Lively arkaplani icin salt okunur veri ucu. Cihaz anahtari (x-checkpaper-anahtar) dogrulanir ve
// yalnizca o cihazin sahibinin verisi dondurulur. Dogrulama + okuma tek SQL fonksiyonundadir
// (checkpaper.cihaz_okuma_verisi); user_id TypeScript'e hic cikmaz. Hesap yapilmaz: ham veri doner.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0'

import { arkaplanIstegiIsle } from './handler.ts'

// Supabase bu iki degiskeni Edge Functions'a otomatik verir. Yeni API anahtari modelinde
// servis anahtari degisken adinin dagitimdan once dogrulanmasi gerekir (README).
const url = Deno.env.get('SUPABASE_URL')
const servisAnahtari = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

const istemci =
  url && servisAnahtari
    ? createClient(url, servisAnahtari, {
        db: { schema: 'checkpaper' },
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null

Deno.serve((istek) =>
  arkaplanIstegiIsle(istek, {
    okumaVerisi: async (anahtar) => {
      if (!istemci) throw new Error('Supabase ortam degiskenleri eksik')
      const { data, error } = await istemci.rpc('cihaz_okuma_verisi', { p_anahtar: anahtar })
      if (error) throw new Error(error.message)
      return data
    },
    simdi: () => new Date(),
    log: (mesaj) => console.log(`arkaplan ${mesaj}`),
  }),
)
