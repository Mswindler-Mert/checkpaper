import type { Kart } from '@checkpaper/core'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react'

import { isaretSecenekleri, type IsaretSecenegi } from '../gorunum.ts'
import type { IsaretGirdisi, IsaretSonucu } from '../veri/istemci.ts'
import type { IsaretIstegi } from '../veri/useArkaplanVerisi.ts'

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
  bekliyor,
  isaretle,
  kapat,
}: {
  kart: Kart
  bugun: string
  renk: string
  konum: MenuKonumu
  bekliyor: boolean
  isaretle: (istek: IsaretIstegi) => Promise<IsaretSonucu>
  kapat: () => void
}) {
  const menuRef = useRef<HTMLDivElement | null>(null)
  const [koordinat, setKoordinat] = useState<{ x: number; y: number } | null>(null)

  const secenekler = isaretSecenekleri(kart)

  const konumuHesapla = useCallback(() => {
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
  }, [konum])

  useLayoutEffect(() => {
    konumuHesapla()
  }, [konumuHesapla])

  useEffect(() => {
    window.addEventListener('resize', konumuHesapla)
    return () => window.removeEventListener('resize', konumuHesapla)
  }, [konumuHesapla])

  const kartaOdaklan = useCallback(() => {
    const hedefId = kart.hedefId
    window.requestAnimationFrame(() => {
      const kartlar = document.querySelectorAll<HTMLElement>('[data-hedef-kart]')
      for (const oge of kartlar) {
        if (oge.dataset['hedefKart'] === hedefId) {
          oge.focus()
          break
        }
      }
    })
  }, [kart.hedefId])

  useEffect(() => {
    const el = menuRef.current
    if (!el) return
    const ilkDugme = el.querySelector<HTMLButtonElement>('button:not(:disabled)')
    if (ilkDugme) {
      ilkDugme.focus()
    } else {
      el.focus()
    }
  }, [])

  useEffect(() => {
    const tusDinle = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        kapat()
        kartaOdaklan()
        return
      }
      if (e.key === 'Tab' && menuRef.current) {
        const dugmeler = Array.from(
          menuRef.current.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
        )
        if (dugmeler.length === 0) {
          e.preventDefault()
          return
        }
        const ilk = dugmeler[0]!
        const son = dugmeler[dugmeler.length - 1]!
        const aktif = document.activeElement
        if (e.shiftKey) {
          if (aktif === ilk || !menuRef.current.contains(aktif)) {
            e.preventDefault()
            son.focus()
          }
        } else if (aktif === son || !menuRef.current.contains(aktif)) {
          e.preventDefault()
          ilk.focus()
        }
      }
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
  }, [kapat, kartaOdaklan])

  const secenekTikla = (secenek: IsaretSecenegi) => {
    if (bekliyor) return
    const girdi: IsaretGirdisi = secenek.not
      ? { goal_id: kart.hedefId, tarih: bugun, deger: secenek.deger, not: secenek.not }
      : { goal_id: kart.hedefId, tarih: bugun, deger: secenek.deger }

    void isaretle({
      hedefId: kart.hedefId,
      hedefBaslik: kart.baslik,
      isaretler: [girdi],
    })
    kapat()
    kartaOdaklan()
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
      tabIndex={-1}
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
            disabled={bekliyor}
            data-sil={s.deger === null ? 'true' : undefined}
            className="isaret-menu-dugme"
            onClick={() => secenekTikla(s)}
          >
            {s.etiket}
          </button>
        ))}
      </div>

      {bekliyor && <p className="isaret-menu-durum">Kaydediliyor…</p>}
    </div>
  )
}
