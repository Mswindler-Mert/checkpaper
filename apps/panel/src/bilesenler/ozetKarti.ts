import type { Halka, HaftalikOzet } from '@checkpaper/core'

import {
  GUN_HARFLERI,
  haftaAraligiMetni,
  ozetBasligi,
  ozetSatirPlani,
  zincirMetni,
} from './ozetMetni.ts'
import {
  EN_COK_SATIR,
  FILIGRAN_Y,
  KART_GENISLIK,
  KART_YUKSEKLIK,
  ozetYerlesimi,
} from './ozetYerlesim.ts'

export { KART_GENISLIK, KART_YUKSEKLIK }

const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"

const RENK = {
  zemin1: '#09090b',
  zemin2: '#18181b',
  yazi: '#f4f4f5',
  soluk: '#a1a1aa',
  cizgi: '#27272a',
  tam: '#10b981',
  bronz: '#f59e0b',
  kalkan: '#38bdf8',
  bos: '#ef4444',
  notr: '#3f3f46',
  /** Sürmekte olan bugün: başarısız değil, nötr koyu zemin + belirgin çerçeve. */
  devamZemin: '#27272a',
  devamCerceve: '#a1a1aa',
} as const

function halkaRengi(halka: Halka | null): string | null {
  switch (halka) {
    case 'tam':
      return RENK.tam
    case 'bronz':
      return RENK.bronz
    case 'kalkan':
      return RENK.kalkan
    case 'yok':
      return RENK.bos
    case 'notr':
      return RENK.notr
    default:
      return null
  }
}

function yuvarlakDikdortgen(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  g: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + g, y, x + g, y + h, r)
  ctx.arcTo(x + g, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + g, y, r)
  ctx.closePath()
}

function metin(
  ctx: CanvasRenderingContext2D,
  yazi: string,
  x: number,
  y: number,
  boyut: number,
  renk: string,
  agirlik: 400 | 600 | 700 = 400,
  hiza: CanvasTextAlign = 'left',
) {
  ctx.font = `${agirlik} ${boyut}px ${FONT}`
  ctx.fillStyle = renk
  ctx.textAlign = hiza
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(yazi, x, y)
}

/** Uzun başlığı `genislik` içine sığacak şekilde `…` ile keser. */
function sigdir(ctx: CanvasRenderingContext2D, yazi: string, genislik: number): string {
  if (ctx.measureText(yazi).width <= genislik) return yazi
  let kes = yazi
  while (kes.length > 1 && ctx.measureText(`${kes}…`).width > genislik) kes = kes.slice(0, -1)
  return `${kes}…`
}

/**
 * Haftalık özet kartını (1080×1920) verilen bağlama çizer. Tüm hesap `core`dadır; burada yalnızca çizim vardır.
 * Panelin koyu temasıyla aynı renk dili: zümrüt = tam, kehribar = bronz, gök mavisi = kalkan, kırmızı = boş.
 */
export function ozetKartiniCiz(ctx: CanvasRenderingContext2D, ozet: HaftalikOzet): void {
  const zemin = ctx.createLinearGradient(0, 0, 0, KART_YUKSEKLIK)
  zemin.addColorStop(0, RENK.zemin1)
  zemin.addColorStop(1, RENK.zemin2)
  ctx.fillStyle = zemin
  ctx.fillRect(0, 0, KART_GENISLIK, KART_YUKSEKLIK)

  const kenar = 90
  const icGenislik = KART_GENISLIK - kenar * 2
  const plan = ozetSatirPlani(ozet, EN_COK_SATIR)
  const yer = ozetYerlesimi(plan.satirlar.length + (plan.fazlaMetni ? 1 : 0))

  // Başlık
  metin(ctx, 'CHECKPAPER', kenar, 170, 40, RENK.tam, 700)
  metin(ctx, ozetBasligi(ozet), kenar, 280, 100, RENK.yazi, 700)
  metin(ctx, haftaAraligiMetni(ozet.haftaBaslangici, ozet.haftaSonu), kenar, 345, 44, RENK.soluk)

  // 7 günlük halka şeridi
  const hucre = 110
  const aralik = (icGenislik - hucre * 7) / 6
  const seritY = yer.seritY
  ozet.gunler.forEach((gun, i) => {
    const x = kenar + i * (hucre + aralik)
    const renk = halkaRengi(gun.halka)
    yuvarlakDikdortgen(ctx, x, seritY, hucre, hucre, 30)
    if (gun.devam) {
      // Bugün henüz bitmedi: kırmızı (boş) yerine nötr koyu zemin ve belirgin çerçeve.
      ctx.fillStyle = RENK.devamZemin
      ctx.fill()
      ctx.strokeStyle = RENK.devamCerceve
      ctx.lineWidth = 6
      ctx.stroke()
    } else if (renk) {
      ctx.fillStyle = renk
      ctx.globalAlpha = gun.halka === 'notr' ? 0.5 : 1
      ctx.fill()
      ctx.globalAlpha = 1
    } else {
      ctx.strokeStyle = RENK.cizgi
      ctx.lineWidth = 4
      ctx.stroke()
    }
    const harfRengi = gun.devam
      ? RENK.yazi
      : gun.halka === null || gun.halka === 'notr'
        ? RENK.soluk
        : '#09090b'
    metin(
      ctx,
      GUN_HARFLERI[i] ?? '',
      x + hucre / 2,
      seritY + hucre / 2 + 15,
      44,
      harfRengi,
      700,
      'center',
    )
    if (gun.halka === 'kalkan') {
      metin(ctx, '🛡', x + hucre / 2, seritY + hucre + 56, 38, RENK.kalkan, 400, 'center')
    }
  })

  // Sayaçlar
  const sayaclar: Array<[number, string, string]> = [
    [ozet.tam, 'tam', RENK.tam],
    [ozet.bronz, 'bronz', RENK.bronz],
    [ozet.kalkan, 'kalkan', RENK.kalkan],
    [ozet.bos, 'boş', RENK.bos],
  ]
  const sayacGenislik = icGenislik / 4
  sayaclar.forEach(([deger, etiket, renk], i) => {
    const x = kenar + i * sayacGenislik + sayacGenislik / 2
    metin(ctx, String(deger), x, yer.sayacY, 110, renk, 700, 'center')
    metin(ctx, etiket, x, yer.sayacEtiketY, 38, RENK.soluk, 400, 'center')
  })

  // Zincir kutusu
  const kutuY = yer.kutuY
  yuvarlakDikdortgen(ctx, kenar, kutuY, icGenislik, yer.kutuYukseklik, 36)
  ctx.fillStyle = '#ffffff10'
  ctx.fill()
  ctx.strokeStyle = RENK.cizgi
  ctx.lineWidth = 3
  ctx.stroke()
  const ky = (d: number) => kutuY + Math.round((d * yer.kutuYukseklik) / 190)
  metin(ctx, 'Zincir', kenar + 50, ky(72), 38, RENK.soluk)
  metin(ctx, zincirMetni(ozet), kenar + 50, ky(150), 76, RENK.yazi, 700)
  metin(ctx, ozet.unvan, KART_GENISLIK - kenar - 50, ky(78), 42, RENK.tam, 600, 'right')
  if (ozet.kalkanHakki > 0) {
    metin(
      ctx,
      `🛡 × ${ozet.kalkanHakki}`,
      KART_GENISLIK - kenar - 50,
      ky(150),
      52,
      RENK.kalkan,
      600,
      'right',
    )
  }

  // Hedefler
  const yuvaSayisi = plan.satirlar.length + (plan.fazlaMetni ? 1 : 0)
  if (yuvaSayisi > 0) metin(ctx, 'Hedefler', kenar, yer.hedeflerBaslikY, 40, RENK.soluk, 600)
  const t = yer.baslikPunto
  plan.satirlar.forEach((satir, i) => {
    const y = yer.satirBaslangicY + i * yer.satirYuksekligi
    // Başlık, sağdaki değer metninden arta kalan genişliğe sığdırılır (uzun başlıklar gereksiz kesilmesin).
    ctx.font = `400 ${yer.degerPunto}px ${FONT}`
    const degerGenislik = ctx.measureText(satir.deger).width
    ctx.font = `600 ${t}px ${FONT}`
    const baslik = sigdir(ctx, satir.baslik, icGenislik - degerGenislik - 40)
    metin(ctx, baslik, kenar, y + t, t, RENK.yazi, 600)
    metin(ctx, satir.deger, KART_GENISLIK - kenar, y + t, yer.degerPunto, RENK.soluk, 400, 'right')
    const cubukY = y + t + yer.cubukOfset
    const h = yer.cubukYuksekligi
    yuvarlakDikdortgen(ctx, kenar, cubukY, icGenislik, h, h / 2)
    ctx.fillStyle = RENK.cizgi
    ctx.fill()
    if (satir.oran > 0) {
      yuvarlakDikdortgen(ctx, kenar, cubukY, Math.max(h, icGenislik * satir.oran), h, h / 2)
      ctx.fillStyle = RENK.bronz
      ctx.fill()
    }
    if (satir.tamOrani > 0) {
      yuvarlakDikdortgen(ctx, kenar, cubukY, Math.max(h, icGenislik * satir.tamOrani), h, h / 2)
      ctx.fillStyle = RENK.tam
      ctx.fill()
    }
  })
  if (plan.fazlaMetni) {
    const y = yer.satirBaslangicY + plan.satirlar.length * yer.satirYuksekligi
    metin(ctx, plan.fazlaMetni, kenar, y + t, Math.round(t * 0.9), RENK.soluk, 600)
  }

  // Filigran: ALT_BOLGE_Y altındaki sabit bölgede, hedef satırlarından bağımsız.
  metin(ctx, 'checkpaper', KART_GENISLIK / 2, FILIGRAN_Y, 34, RENK.notr, 600, 'center')
}
