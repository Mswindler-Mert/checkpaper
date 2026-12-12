// Sağlık testi: packages/core'un Deno'da (Edge Functions) değiştirilmeden çalıştığını doğrular.
// Veri okumaz, kimlik istemez (config.jsonc: verify_jwt = false), yalnızca saati ve gün anahtarını döndürür.
import { gunAnahtari, VARSAYILAN_GUN_BASLANGICI } from '../../../packages/core/src/index.ts'

Deno.serve(() => {
  const simdi = new Date()
  const govde = {
    tamam: true,
    zaman: simdi.toISOString(),
    gun: gunAnahtari(simdi, VARSAYILAN_GUN_BASLANGICI),
  }
  return new Response(JSON.stringify(govde), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
})
