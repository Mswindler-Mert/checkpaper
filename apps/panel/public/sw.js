/*
 * Panelin çevrimdışı açılması: yalnız uygulama dosyaları (HTML, JS, CSS, yazı tipi) saklanır.
 * Supabase istekleri başka adrese gittiği için buraya hiç uğramaz; veri önbelleği `db/onbellek.ts`'te.
 * Sayfa her zaman önce ağdan istenir, yeni sürüm bu yüzden beklemeden gelir.
 */
const DEPO = 'checkpaper-kabuk-1'
const KOK = '/'

const govdedenYollar = (metin, desen) => [...metin.matchAll(desen)].map((e) => e[1])

/** Ana sayfayı ve andığı paket dosyalarını saklar, artık anılmayanları siler. */
async function kabuguSakla(yanit) {
  const depo = await caches.open(DEPO)
  const html = await yanit.clone().text()
  const yollar = new Set(govdedenYollar(html, /(?:src|href)="(\/[^"]+)"/g))
  for (const yol of [...yollar]) {
    if (!(await depo.match(yol))) await depo.add(yol)
    if (!yol.endsWith('.css')) continue
    const css = await (await depo.match(yol)).text()
    for (const alt of govdedenYollar(css, /url\(["']?(\/[^"')]+)["']?\)/g)) {
      yollar.add(alt)
      if (!(await depo.match(alt))) await depo.add(alt)
    }
  }
  // Kök en son yazılır: dosyaları eksik bir sayfa hiçbir zaman saklanmış olmaz.
  await depo.put(KOK, yanit)
  for (const istek of await depo.keys()) {
    const yol = new URL(istek.url).pathname
    if (yol !== KOK && !yollar.has(yol)) await depo.delete(istek)
  }
}

self.addEventListener('install', (olay) => {
  olay.waitUntil(
    fetch(KOK, { cache: 'no-cache' })
      .then((yanit) => {
        if (!yanit.ok) throw new Error(`Ana sayfa alınamadı: ${yanit.status}`)
        return kabuguSakla(yanit)
      })
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (olay) => {
  olay.waitUntil(self.clients.claim())
})

async function sayfa(olay) {
  try {
    const yanit = await fetch(olay.request)
    if (yanit.ok) olay.waitUntil(kabuguSakla(yanit.clone()).catch(() => {}))
    return yanit
  } catch (hata) {
    const saklanan = await caches.match(KOK)
    if (saklanan) return saklanan
    throw hata
  }
}

self.addEventListener('fetch', (olay) => {
  const adres = new URL(olay.request.url)
  if (olay.request.method !== 'GET' || adres.origin !== self.location.origin) return
  if (olay.request.mode === 'navigate') {
    if (adres.pathname === KOK) olay.respondWith(sayfa(olay))
    return
  }
  // Paket dosyalarının adı içeriğinden gelir, değişmez; simge ve manifest önce ağdan istenir.
  olay.respondWith(
    adres.pathname.startsWith('/assets/')
      ? caches.match(olay.request).then((y) => y ?? fetch(olay.request))
      : fetch(olay.request).catch(async (hata) => {
          const saklanan = await caches.match(olay.request)
          if (saklanan) return saklanan
          throw hata
        }),
  )
})
