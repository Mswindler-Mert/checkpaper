/** Çıkışta bekleyen "geri al" işinin en çok bekleneceği süre. */
export const CIKIS_BEKLEME_MS = 2_000

export interface CikisBagimliliklari {
  bekleyeniBitir: () => Promise<void>
  yazmayiDurdur: () => void
  oturumuKapat: (secenek?: { scope: 'local' }) => Promise<{ error: unknown }>
  temizle: () => Promise<void> | void
  beklemeMs?: number
}

/**
 * Bekleyen "geri al" işini yazıp kısa süre bekler, önbellek yazıcısını durdurur, oturumu kapatır
 * (ağ yoksa yerel oturumu siler) ve sonunda istemci verisini kesin olarak temizler.
 */
export async function oturumuGuvenliKapat({
  bekleyeniBitir,
  yazmayiDurdur,
  oturumuKapat,
  temizle,
  beklemeMs = CIKIS_BEKLEME_MS,
}: CikisBagimliliklari): Promise<void> {
  let zamanlayici: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      bekleyeniBitir().catch(() => {}),
      new Promise<void>((coz) => {
        zamanlayici = setTimeout(coz, beklemeMs)
      }),
    ])
  } finally {
    clearTimeout(zamanlayici)
  }

  yazmayiDurdur()

  let yerelGerekli = false
  try {
    const sonuc = await oturumuKapat()
    if (sonuc?.error) yerelGerekli = true
  } catch {
    yerelGerekli = true
  }

  if (yerelGerekli) {
    try {
      await oturumuKapat({ scope: 'local' })
    } catch {
      // Yerel kapatma da hata verirse yine de bellekteki oturum temizlenir.
    }
  }

  await temizle()
}
