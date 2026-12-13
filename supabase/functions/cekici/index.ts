// Zamanlanmis cekici: pg_cron + pg_net her 15 dakikada POST eder (x-checkpaper-cron basligi).
// Chess.com (herkese acik API) ve Hevy (HEVY_API_KEY + HEVY_USER_ID) verisini daily_metrics'e yazar.
// Gerekli sirlar yalnizca Supabase secrets'ta durur:
//   CEKICI_CRON_SECRET  (zorunlu; Vault'taki checkpaper_cekici_gizli ile ayni deger)
//   HEVY_API_KEY, HEVY_USER_ID  (ikisi de varsa Hevy acilir)
//   CEKICI_USER_AGENT  (istege bagli)
import { createClient } from 'npm:@supabase/supabase-js@2.120.0'

import { cekiciIstegiIsle, type KullaniciAyari } from './handler.ts'
import {
  VARSAYILAN_USER_AGENT,
  chessComOyunlariGetir,
  hevyAntrenmanlariGetir,
} from './kaynaklar.ts'

const url = Deno.env.get('SUPABASE_URL')
const servisAnahtari = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const cronGizli = Deno.env.get('CEKICI_CRON_SECRET')
const hevyAnahtar = Deno.env.get('HEVY_API_KEY')
const hevyKullaniciId = Deno.env.get('HEVY_USER_ID')
const userAgent = Deno.env.get('CEKICI_USER_AGENT') || VARSAYILAN_USER_AGENT

const istemci =
  url && servisAnahtari
    ? createClient(url, servisAnahtari, {
        db: { schema: 'checkpaper' },
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null

function istemciAl() {
  if (!istemci) throw new Error('Supabase ortam degiskenleri eksik')
  return istemci
}

const fetchFn = (girdi: string, init?: RequestInit) => fetch(girdi, init)

Deno.serve((istek) =>
  cekiciIstegiIsle(istek, {
    cronGizli,
    hevyKullaniciId: hevyAnahtar && hevyKullaniciId ? hevyKullaniciId : null,
    kullanicilar: async () => {
      const { data, error } = await istemciAl()
        .from('ayarlar')
        .select('user_id, gun_baslangici, saat_dilimi, chess_com_kullanici, hevy_etkin')
        .or('chess_com_kullanici.not.is.null,hevy_etkin.eq.true')
      if (error) throw new Error(error.message)
      return (data ?? []).map((satir): KullaniciAyari => ({
        userId: satir.user_id,
        gunBaslangici: String(satir.gun_baslangici).slice(0, 5),
        saatDilimi: satir.saat_dilimi,
        chessComKullanici: satir.chess_com_kullanici,
        hevyEtkin: satir.hevy_etkin === true,
      }))
    },
    chessComOyunlari: (kullanici, aylar) =>
      chessComOyunlariGetir(fetchFn, kullanici, aylar, userAgent),
    hevyAntrenmanlari: (pencereBaslangicMs) => {
      if (!hevyAnahtar) throw new Error('HEVY_API_KEY tanimli degil')
      return hevyAntrenmanlariGetir(fetchFn, hevyAnahtar, pencereBaslangicMs, userAgent)
    },
    esitle: async (girdi) => {
      const { data, error } = await istemciAl().rpc('metrik_esitle', {
        p_user_id: girdi.userId,
        p_kaynak: girdi.kaynak,
        p_metrikler: [...girdi.metrikler],
        p_bas: girdi.ilk,
        p_bit: girdi.son,
        p_satirlar: girdi.satirlar,
        p_eksikleri_sil: girdi.eksikleriSil,
      })
      if (error) throw new Error(error.message)
      return typeof data === 'number' ? data : 0
    },
    simdi: () => new Date(),
    log: (mesaj) => console.log(`cekici ${mesaj}`),
  }),
)
