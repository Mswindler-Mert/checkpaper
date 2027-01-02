import { gunEkle, gunAnahtariYap } from '@checkpaper/core'

import {
  DEMO_KULLANICI,
  ornekTablolar,
  yeniKimlik,
  type Satir,
  type Tablolar,
} from './ornekVeri.ts'

/**
 * Deneme modu (`npm run demo`): ağa hiç çıkmadan, bellekteki örnek veriyle çalışan küçük PostgREST taklidi.
 * Yalnız panelin kullandığı istek biçimlerini bilir. Sayfa yenilenince veri başa döner.
 */
export const DEMO_ADRESI = 'http://demo.localhost'
export const DEMO_OTURUM_ANAHTARI = 'checkpaper-demo-oturum'

const SORGU_SOZCUKLERI = new Set(['select', 'order', 'offset', 'limit', 'on_conflict', 'columns'])

function demoOturumu() {
  const bitis = Math.floor(Date.now() / 1000) + 10 * 365 * 86_400
  return {
    access_token: 'demo',
    refresh_token: 'demo',
    token_type: 'bearer',
    expires_in: 10 * 365 * 86_400,
    expires_at: bitis,
    user: {
      id: DEMO_KULLANICI,
      aud: 'authenticated',
      email: 'deneme@ornek.com',
      app_metadata: {},
      user_metadata: {},
      created_at: '2026-01-01T00:00:00Z',
    },
  }
}

/** Panel doğrudan örnek verinin içinde açılsın diye deneme oturumunu tarayıcıya koyar. */
export function demoOturumunuAc(): void {
  localStorage.setItem(DEMO_OTURUM_ANAHTARI, JSON.stringify(demoOturumu()))
}

function karsilastir(a: unknown, b: unknown): number {
  if (a === b) return 0
  if (a === null || a === undefined) return 1
  if (b === null || b === undefined) return -1
  return a < b ? -1 : 1
}

function suzgecten(satir: Satir, parametreler: URLSearchParams): boolean {
  for (const [alan, kural] of parametreler) {
    if (SORGU_SOZCUKLERI.has(alan)) continue
    const nokta = kural.indexOf('.')
    const islem = kural.slice(0, nokta)
    const beklenen = kural.slice(nokta + 1)
    const deger = satir[alan]
    if (islem === 'eq' && String(deger) !== beklenen) return false
    if (islem === 'gt' && !(new Date(String(deger)).getTime() > Date.parse(beklenen))) return false
    if (islem === 'is' && !(beklenen === 'null' && deger === null)) return false
    if (islem === 'in' && !beklenen.slice(1, -1).split(',').includes(String(deger))) return false
  }
  return true
}

function sirala(satirlar: Satir[], siralama: string | null): Satir[] {
  if (!siralama) return satirlar
  const kurallar = siralama.split(',').map((k) => k.split('.'))
  return [...satirlar].sort((a, b) => {
    for (const [alan = '', yon] of kurallar) {
      const fark = karsilastir(a[alan], b[alan])
      if (fark !== 0) return yon === 'desc' ? -fark : fark
    }
    return 0
  })
}

const gunOtele = (gun: unknown, adim: number) =>
  typeof gun === 'string' ? gunEkle(gunAnahtariYap(gun), adim) : null

/** Veritabanındaki `gorev_tekrarla` tetikleyicisinin sade karşılığı: biten tekrarın sonraki kopyası. */
function tekrarKopyasi(satir: Satir): Satir {
  const adim = satir['tekrar'] === 'haftalik' ? 7 : 1
  return {
    ...satir,
    id: yeniKimlik(),
    gun: gunOtele(satir['gun'], adim),
    hafta: gunOtele(satir['hafta'], adim),
    son_tarih:
      typeof satir['son_tarih'] === 'string'
        ? new Date(Date.parse(satir['son_tarih']) + adim * 86_400_000).toISOString()
        : null,
    yapildi: null,
    olusturuldu: new Date().toISOString(),
  }
}

const json = (govde: unknown, durum = 200, basliklar: Record<string, string> = {}) =>
  new Response(durum === 204 ? null : JSON.stringify(govde), {
    status: durum,
    headers: { 'content-type': 'application/json', ...basliklar },
  })

function cagri(tablolar: Tablolar, ad: string, g: Satir): Response {
  const ortak = { user_id: DEMO_KULLANICI, guncellendi: new Date().toISOString() }
  if (ad === 'hedef_olustur') {
    const id = yeniKimlik()
    tablolar['goals']?.push({
      ...ortak,
      id,
      baslik: g['p_baslik'],
      metrik: g['p_metrik'],
      periyot: g['p_periyot'],
      yon: g['p_yon'],
      sira: g['p_sira'],
      arkaplanda_goster: g['p_arkaplanda_goster'],
      bitis_tarihi: null,
      olusturuldu: new Date().toISOString(),
    })
    tablolar['goal_versions']?.push({
      ...ortak,
      id: yeniKimlik(),
      goal_id: id,
      gecerli_baslangic: g['p_gecerli_baslangic'],
      tam_esik: g['p_tam_esik'],
      bronz_esik: g['p_bronz_esik'],
      aktif_gunler: g['p_aktif_gunler'],
    })
    return json(id)
  }
  return json({ message: 'Deneme modunda cihaz anahtarı üretilmez.' }, 400)
}

function tabloIstegi(tablolar: Tablolar, tablo: string, istek: Request, url: URL, govde: unknown) {
  const satirlar = (tablolar[tablo] ??= [])
  const p = url.searchParams
  const secilen = satirlar.filter((s) => suzgecten(s, p))
  const tekNesne = istek.headers.get('accept')?.includes('vnd.pgrst.object') ?? false
  const yanit = (liste: Satir[], durum: number) => json(tekNesne ? liste[0] : liste, durum)

  if (istek.method === 'GET' || istek.method === 'HEAD') {
    const sirali = sirala(secilen, p.get('order'))
    const ilk = Number(p.get('offset') ?? 0)
    const sayfa = sirali.slice(ilk, ilk + Number(p.get('limit') ?? sirali.length))
    const sonuc = p.get('select')?.includes('goal_versions(')
      ? sayfa.map((h) => ({
          ...h,
          goal_versions: tablolar['goal_versions']?.filter((v) => v['goal_id'] === h['id']) ?? [],
        }))
      : sayfa
    const aralik = sayfa.length > 0 ? `${ilk}-${ilk + sayfa.length - 1}` : '*'
    return json(tekNesne ? sonuc[0] : sonuc, 200, { 'content-range': `${aralik}/${sirali.length}` })
  }

  if (istek.method === 'POST') {
    const gelenler = (Array.isArray(govde) ? govde : [govde]) as Satir[]
    const anahtarlar = p.get('on_conflict')?.split(',') ?? []
    const sonuc = gelenler.map((gelen) => {
      const eski =
        anahtarlar.length > 0
          ? satirlar.find((s) =>
              anahtarlar.every((a) => gelen[a] === undefined || s[a] === gelen[a]),
            )
          : undefined
      if (eski) return Object.assign(eski, gelen)
      const simdi = new Date().toISOString()
      const yeni: Satir = {
        id: yeniKimlik(),
        user_id: DEMO_KULLANICI,
        yapildi: null,
        olusturuldu: simdi,
        guncellendi: simdi,
        ...gelen,
      }
      satirlar.push(yeni)
      return yeni
    })
    return yanit(sonuc, 201)
  }

  if (istek.method === 'PATCH') {
    for (const satir of secilen) {
      const degisen = govde as Satir
      if (tablo === 'gorevler' && !satir['yapildi'] && degisen['yapildi'] && satir['tekrar']) {
        satirlar.push(tekrarKopyasi(satir))
        satir['tekrar'] = null
      }
      Object.assign(satir, degisen)
    }
    return yanit(secilen, 200)
  }

  // DELETE: hedef ya da ders silinince bağlı satırlar da gider (veritabanındaki kaskad).
  tablolar[tablo] = satirlar.filter((s) => !secilen.includes(s))
  for (const [bagli, alan] of [
    ['goal_versions', 'goal_id'],
    ['manual_marks', 'goal_id'],
    ['ders_konulari', 'ders_id'],
  ] as const) {
    if (tablo !== 'goals' && tablo !== 'dersler') break
    tablolar[bagli] = (tablolar[bagli] ?? []).filter(
      (s) => !secilen.some((silinen) => silinen['id'] === s[alan]),
    )
  }
  return yanit(secilen, 200)
}

/** `createClient` için `fetch` yerine geçer; bilinmeyen adrese asla gerçek istek atmaz. */
export function demoFetchYap(simdi: Date = new Date()): typeof fetch {
  const tablolar = ornekTablolar(simdi)
  return async (girdi, secenekler) => {
    const istek = new Request(girdi, secenekler)
    const url = new URL(istek.url)
    if (url.pathname.startsWith('/auth/v1/')) {
      if (url.pathname.endsWith('/logout')) return json(null, 204)
      return json(url.pathname.endsWith('/user') ? demoOturumu().user : demoOturumu())
    }
    const metin = istek.method === 'GET' || istek.method === 'HEAD' ? '' : await istek.text()
    const govde: unknown = metin === '' ? {} : JSON.parse(metin)
    const cagriAdi = /^\/rest\/v1\/rpc\/(\w+)$/.exec(url.pathname)?.[1]
    if (cagriAdi) return cagri(tablolar, cagriAdi, govde as Satir)
    const tablo = /^\/rest\/v1\/(\w+)$/.exec(url.pathname)?.[1]
    if (tablo) return tabloIstegi(tablolar, tablo, istek, url, govde)
    return json({ message: 'Deneme modunda bu istek yok.' }, 404)
  }
}
