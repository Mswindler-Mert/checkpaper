import type { Halka, HaftalikOzet } from '@checkpaper/core'

import {
  GUN_HARFLERI,
  haftaAraligiMetni,
  ozetBasligi,
  ozetSatirlari,
  zincirMetni,
} from './ozetMetni.ts'

/** Instagram story boyutu (9:16). */
export const KART_GENISLIK = 1080
export const KART_YUKSEKLIK = 1920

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

  // Başlık
  metin(ctx, 'CHECKPAPER', kenar, 170, 40, RENK.tam, 700)
  metin(ctx, ozetBasligi(ozet), kenar, 280, 100, RENK.yazi, 700)
  metin(ctx, haftaAraligiMetni(ozet.haftaBaslangici, ozet.haftaSonu), kenar, 345, 44, RENK.soluk)

  // 7 günlük halka şeridi
  const hucre = 110
  const aralik = (icGenislik - hucre * 7) / 6
  const seritY = 470
  ozet.gunler.forEach((gun, i) => {
    const x = kenar + i * (hucre + aralik)
    const renk = halkaRengi(gun.halka)
    yuvarlakDikdortgen(ctx, x, seritY, hucre, hucre, 30)
    if (renk) {
      ctx.fillStyle = renk
      ctx.globalAlpha = gun.halka === 'notr' ? 0.5 : 1
      ctx.fill()
      ctx.globalAlpha = 1
    } else {
      ctx.strokeStyle = RENK.cizgi
      ctx.lineWidth = 4
      ctx.stroke()
    }
    const harfRengi = gun.halka === null || gun.halka === 'notr' ? RENK.soluk : '#09090b'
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
    metin(ctx, String(deger), x, 780, 110, renk, 700, 'center')
    metin(ctx, etiket, x, 835, 38, RENK.soluk, 400, 'center')
  })

  // Zincir kutusu
  const kutuY = 920
  yuvarlakDikdortgen(ctx, kenar, kutuY, icGenislik, 190, 36)
  ctx.fillStyle = '#ffffff10'
  ctx.fill()
  ctx.strokeStyle = RENK.cizgi
  ctx.lineWidth = 3
  ctx.stroke()
  metin(ctx, 'Zincir', kenar + 50, kutuY + 72, 38, RENK.soluk)
  metin(ctx, zincirMetni(ozet), kenar + 50, kutuY + 150, 76, RENK.yazi, 700)
  metin(ctx, ozet.unvan, KART_GENISLIK - kenar - 50, kutuY + 78, 42, RENK.tam, 600, 'right')
  if (ozet.kalkanHakki > 0) {
    metin(
      ctx,
      `🛡 × ${ozet.kalkanHakki}`,
      KART_GENISLIK - kenar - 50,
      kutuY + 150,
      52,
      RENK.kalkan,
      600,
      'right',
    )
  }

  // Hedefler
  const satirlar = ozetSatirlari(ozet)
  let y = 1210
  if (satirlar.length > 0) metin(ctx, 'Hedefler', kenar, y, 40, RENK.soluk, 600)
  y += 50
  for (const satir of satirlar) {
    ctx.font = `600 44px ${FONT}`
    const baslik = sigdir(ctx, satir.baslik, icGenislik * 0.55)
    metin(ctx, baslik, kenar, y + 44, 44, RENK.yazi, 600)
    metin(ctx, satir.deger, KART_GENISLIK - kenar, y + 44, 36, RENK.soluk, 400, 'right')
    const cubukY = y + 70
    yuvarlakDikdortgen(ctx, kenar, cubukY, icGenislik, 20, 10)
    ctx.fillStyle = RENK.cizgi
    ctx.fill()
    if (satir.oran > 0) {
      yuvarlakDikdortgen(ctx, kenar, cubukY, Math.max(20, icGenislik * satir.oran), 20, 10)
      ctx.fillStyle = RENK.bronz
      ctx.fill()
    }
    if (satir.tamOrani > 0) {
      yuvarlakDikdortgen(ctx, kenar, cubukY, Math.max(20, icGenislik * satir.tamOrani), 20, 10)
      ctx.fillStyle = RENK.tam
      ctx.fill()
    }
    y += 130
  }

  metin(ctx, 'checkpaper', KART_GENISLIK / 2, KART_YUKSEKLIK - 90, 34, RENK.notr, 600, 'center')
}
