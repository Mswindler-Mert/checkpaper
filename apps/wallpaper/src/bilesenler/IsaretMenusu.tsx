import type { Kart } from '@checkpaper/core'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'

import { isaretSecenekleri, type IsaretSecenegi } from '../gorunum.ts'
import type { IsaretGirdisi, IsaretSonucu } from '../veri/istemci.ts'

const HATA_METINLERI: Record<Exclude<IsaretSonucu, 'tamam'>, string> = {
  kapsam_yok:
    'Bu anahtarın tik izni yok. Panelden yeni bir Lively anahtarı oluşturup Özelleştir menüsüne yapıştır.',
  yetkisiz: 'Anahtar geçersiz ya da iptal edilmiş.',
  hata: 'Gönderilemedi, sonra tekrar dene.',
}

export interface MenuKonumu {
  left: number
  right: number
  top: number
  bottom: number
}

/** Tıklanan hedef kartının yanında açılan manuel işaretleme cam menüsü. */
export function IsaretMenusu({
  kart,
  bugun,
  renk,
  konum,
  isaretle,
  kapat,
}: {
  kart: Kart
  bugun: string
  renk: string
  konum: MenuKonumu
  isaretle: (isaretler: IsaretGirdisi[]) => Promise<IsaretSonucu>
  kapat: () => void
}) {
  const menuRef = useRef<HTMLDivElement | null>(null)
  const [koordinat, setKoordinat] = useState<{ x: number; y: number } | null>(null)
  const [gonderiliyor, setGonderiliyor] = useState(false)
  const [hata, setHata] = useState<string | null>(null)

  const secenekler = isaretSecenekleri(kart)

  useLayoutEffect(() => {
    const el = menuRef.current
    if (!el) return
    const olcu = el.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    const bosluk = 10
    const kenarPayi = 12

    let x = konum.right + bosluk
    if (x + olcu.width > vw - kenarPayi) {
      x = konum.left - olcu.width - bosluk
    }
    if (x < kenarPayi) {
      x = Math.max(kenarPayi, Math.min(konum.left, vw - olcu.width - kenarPayi))
    }

    const y = Math.max(kenarPayi, Math.min(konum.top, vh - olcu.height - kenarPayi))
    setKoordinat({ x, y })
  }, [konum, kart.hedefId, hata, gonderiliyor])

  useEffect(() => {
    const tusDinle = (e: KeyboardEvent) => {
      if (e.key === 'Escape') kapat()
    }
    const disTikDinle = (e: PointerEvent) => {
      const hedef = e.target as Element | null
      if (menuRef.current?.contains(hedef)) return
      if (hedef?.closest('[data-hedef-kart]')) return
      kapat()
    }
    window.addEventListener('keydown', tusDinle)
    document.addEventListener('pointerdown', disTikDinle)
    return () => {
      window.removeEventListener('keydown', tusDinle)
      document.removeEventListener('pointerdown', disTikDinle)
    }
  }, [kapat])

  const secenekTikla = async (secenek: IsaretSecenegi) => {
    if (gonderiliyor) return
    setGonderiliyor(true)
    setHata(null)

    const girdi: IsaretGirdisi = secenek.not
      ? { goal_id: kart.hedefId, tarih: bugun, deger: secenek.deger, not: secenek.not }
      : { goal_id: kart.hedefId, tarih: bugun, deger: secenek.deger }

    const sonuc = await isaretle([girdi])
    if (sonuc === 'tamam') {
      kapat()
      return
    }
    setGonderiliyor(false)
    setHata(HATA_METINLERI[sonuc])
  }

  const stil: CSSProperties = {
    '--renk': renk,
    '--parilti': renk,
    left: koordinat ? `${koordinat.x}px` : `${konum.left}px`,
    top: koordinat ? `${koordinat.y}px` : `${konum.top}px`,
    opacity: koordinat ? undefined : 0,
  } as CSSProperties

  return (
    <div
      ref={menuRef}
      role="dialog"
      aria-label={`${kart.baslik} işaretleme menüsü`}
      className="cam isaret-menu"
      style={stil}
    >
      <div className="isaret-menu-baslik">
        <i />
        <span className="truncate">{kart.baslik}</span>
      </div>

      <div className="isaret-menu-liste">
        {secenekler.map((s) => (
          <button
            key={s.etiket}
            type="button"
            disabled={gonderiliyor}
            data-sil={s.deger === null ? 'true' : undefined}
            className="isaret-menu-dugme"
            onClick={() => void secenekTikla(s)}
          >
            {s.etiket}
          </button>
        ))}
      </div>

      {gonderiliyor && <p className="isaret-menu-durum">Gönderiliyor…</p>}
      {hata && (
        <p className="isaret-menu-hata" role="alert">
          {hata}
        </p>
      )}
    </div>
  )
}
