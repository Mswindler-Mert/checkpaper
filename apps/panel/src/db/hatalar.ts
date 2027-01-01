interface PostgrestBenzeriHata {
  code?: string
  message?: string
  details?: string
}

/** PostgREST ve ağ hatalarını kullanıcıya anlamlı Türkçe mesajlara çevirir. */
export function hataMesajiCoz(hata: unknown): string {
  // Zaten çevrilmiş metin: ikinci kez çevrilirse gerçek neden kaybolmasın.
  if (typeof hata === 'string' && hata.trim() !== '') return hata

  if (hata instanceof Error && !('code' in hata)) {
    return hata.message
  }

  const nesne = (typeof hata === 'object' && hata !== null ? hata : {}) as PostgrestBenzeriHata
  const kod = nesne.code ?? ''
  const mesaj = nesne.message ?? 'Bilinmeyen bir hata oluştu.'

  if (kod === 'PGRST106' || mesaj.toLowerCase().includes('schema must be one of')) {
    return 'checkpaper şeması Supabase Data API > Exposed schemas listesine henüz eklenmemiş (README kurulum adımı 5).'
  }
  if (kod === 'PGRST205' && mesaj.toLowerCase().includes('gorevler')) {
    return 'Görevler tablosu henüz veritabanına eklenmemiş.'
  }
  if (kod === 'PGRST205' && mesaj.toLowerCase().includes('ders')) {
    return 'Dersler tablosu henüz veritabanına eklenmemiş.'
  }
  if (kod === '42501') {
    return 'Yetki hatası (42501): bu işlem için izniniz yok veya oturumunuz sona erdi.'
  }
  if (kod === 'PGRST301' || mesaj.toLowerCase().includes('jwt expired')) {
    return 'Oturum süresi doldu. Lütfen yeniden giriş yapın.'
  }
  return mesaj
}
