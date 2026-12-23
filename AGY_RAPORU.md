# AGY Raporu — `feat/lively-ux-cila`

**Tarih:** 2026-12-20  
**Dal:** `feat/lively-ux-cila` (yalnızca bu feature dalında çalışıldı; `main` dalına merge edilmedi, force push yapılmadı, canlı Supabase migration/deploy çalıştırılmadı)  
**Model Dağılımı:** Ana orkestrasyon ve geliştirme **Gemini Neon (High)**, denetim ve son doğrulama **Gemini Helium (High)**

---

## 1. Başlangıç Durumu ve Devralınan İşler

Önceki oturumdan `feat/lively-ux-cila` dalında `apps/wallpaper/` altında 15 değiştirilmiş ve 4 yeni izlenmeyen dosya devralındı; hiçbir yarım kalmış değişiklik silinmeden veya ezilmeden mevcut çalışma ağacı üzerine devam edildi:

- **Track B (Veri Katmanı, İyimser İşaretleme, Önbellek ve Zamanlayıcılar):**
  - `apps/wallpaper/src/veri/istemci.ts`: İstek zaman aşımları (`GETIR_ZAMAN_ASIMI_MS`, `ISARET_ZAMAN_ASIMI_MS`), `AbortSignal` desteği, yapısal hata sınıflandırması (`BaglantiHataNedeni`, `IsaretSonucu`), cihaz anahtarının yalnızca `x-checkpaper-anahtar` başlığında gönderilmesi.
  - `apps/wallpaper/src/veri/iyimserIsaret.ts`: Saf iyimser işaret uygulama (`iyimserIsaretleriUygula`), nesil tabanlı temizleme (`onaylanmisIslemleriTemizle`), tekrar denenebilirlik ve Türkçe geri alma hata mesajları.
  - `apps/wallpaper/src/veri/ozetOnbellek.ts`: `WeakMap` destekli `(Girdi, bugun)` özet önbelleği (`ozetAl`).
  - `apps/wallpaper/src/veri/zamanlayici.ts`: Dakika sınırına hizalı, görünüm gizliyken duran tek zamanlayıcılı `useDakikaDamgasi`.
  - `apps/wallpaper/src/veri/useArkaplanVerisi.ts`: İyimser tik/silme akışı, geri alma bildirimi, eşzamanlı tıklama tekilleştirme, tek zamanlayıcılı yoklama, `online`/`offline` ve `visibilitychange`/`focus` yönetimi.
  - `apps/wallpaper/src/kutlama/useKutlama.ts`: Geri alma anında kutlama temizliği.
- **Track A (UX, Görsel Cila, Performans ve Erişilebilirlik):**
  - `apps/wallpaper/src/bilesenler/durumMetni.ts` ve `DurumSatiri.tsx`: Durum hapı/kartları, geçen süre ve sonraki deneme geri sayımı, `Yenile` / `Tekrar dene` düğmeleri, saat sapması uyarısı.
  - `apps/wallpaper/src/App.tsx`: İlk açılış çevrimdışı panosu, geri alma bildirim katmanı (`Tekrar dene` + kapatma), `useMemo`/`useCallback` ile memo kararlılığı.
  - `HedefKarti.tsx`, `TamamlananlarKutusu.tsx`, `IsaretMenusu.tsx`, `SaatBlogu.tsx`, `SahneArkaplani.tsx`, `HaftaSeridi.tsx`, `YillikIzgara.tsx`, `ZincirKutusu.tsx`: `React.memo`, bekleyen işlem ("Kaydediliyor" / `…`) gösterimi, kontrast/okunabilirlik iyileştirmeleri.
  - `apps/wallpaper/src/index.css`: Lively performans ilkelerine uygun tek seferlik `transform`/`opacity` animasyonları (sonsuz animasyon, `backdrop-filter` veya `<canvas>` yok), birleştirilmiş `prefers-reduced-motion` kuralları, `:focus-visible` odak çerçeveleri.

---

## 2. Denetim Bulguları ve Tamamlanan Eksikler

Helium denetim ajanı ile yapılan kapsamlı incelemede tespit edilen yüksek ve orta öncelikli eksikler giderildi:

### Track B İyileştirmeleri

1. **Anahtar/sunucu değişiminde hayalet `'gonderiliyor'` işlemi (`useArkaplanVerisi.ts`):** `kimlik` değiştiğinde eski kimliğe ait `iyimserDurum` ve `geriAlmaDurumu` temizlenmiyordu (`A → B → A` geçişinde kart kilitli kalabiliyordu). `kimlik` effect temizliğinde ilgili durumlar sıfırlandı.
2. **POST `'cevrimdisi'` sonrasında zamanlayıcı/sayaç uyumsuzluğu (`useArkaplanVerisi.ts`):** `isaretGonder` `'cevrimdisi'` döndüğünde yoklama döngüsündeki `sonraki` güncellenmiyordu. `cevrimdisiBildirRef` ile hem yoklama zamanlayıcısı hem `sonrakiDeneme` geri sayımı tek noktadan senkronize edildi.
3. **Bozuk `200` yanıtının yerel önbelleği ezmesi (`useArkaplanVerisi.ts`):** `onbellekYaz` çağrısından önce `apiVerisiniGirdiyeCevir(veri)` doğrulaması eklendi; bozuk iç veri geldiğinde mevcut sağlıklı çevrimdışı önbellek korunup geri çekilme ile `sunucu` hatası gösteriliyor.
4. **IPv6 yerel geliştirme desteği (`istemci.ts`):** `uctanAdresiOlustur` içinde `http://[::1]` yerel adres olarak tanındı.
5. **Kutlama geri alma sınır durumları (`useKutlama.ts`):** Saf `kutlamaAdimiHesapla` fonksiyonu ayrıştırıldı; haftalık geri almanın devam eden günlük kutlamayı iptal etmesi ve geri alma bildirimi açıkken aynı hedefin sonradan gelen gerçek tamamlanmasının bastırılması düzeltildi; `window.clearTimeout` yan etkisi state updater dışına taşındı.

### Track A İyileştirmeleri

1. **`IsaretMenusu` klavye erişilebilirliği ve yeniden konumlandırma (`IsaretMenusu.tsx`, `HedefKarti.tsx`, `TamamlananlarKutusu.tsx`, `App.tsx`):**
   - Menü açıldığında odak ilk etkin düğmeye (tümü devre dışıysa diyalog kapsayıcısına) taşınır.
   - `Tab` / `Shift+Tab` diyalog içinde döndürülür; `Escape` veya seçim sonrası odak `requestAnimationFrame` ile ilgili `[data-hedef-kart]` öğesine geri döndürülür (kart açık/tamamlananlar arasında yer değiştirse bile).
   - Pencere `resize` olayında menü konumu yeniden hesaplanır.
   - Kartlara ve tamamlanan haplara `aria-haspopup="dialog"` ve `aria-expanded` eklendi (`TamamlananlarKutusu` memo kararlılığı `acikBitenHedefId` ile korundu); `.tamam-bekliyor` üzerine `aria-hidden="true"` konuldu.
2. **Görsel yerleşim ve odak cilası (`index.css`):**
   - `.geri-alma-bildirim` sağ üstte `.sag-alan` bento kartlarının üzerine binmeyecek şekilde sol üst boşluğa (`top: 5vh; left: max(2.5rem, 5.5vw)`) taşındı.
   - `.bento` kenar boşluğu `4px` → `6px` yapılarak `:focus-visible` çerçevesi + `:hover` yükselmesinin üst kenardan kırpılması önlendi.
   - Bekleyen kart/hap opaklığı (`[data-bekliyor='true']`) hover seçicisiyle ezilmeyecek şekilde netleştirildi.

### Eklenen Testler

- `apps/wallpaper/src/bilesenler/durumMetni.test.ts` (6 test): `gecenSureMetni`, `sonrakiDenemeMetni`, `baglantiHatasiBasligi` tam kapsama.
- `apps/wallpaper/src/kutlama/useKutlama.test.ts` (6 test): İlk yükleme, gün dönümü, kutlama tetikleme, iyimser tamamlama geri alma, işaret kaldırma geri alma bastırma, haftalık geri alma izolasyonu ve bildirim açıkken gerçek tamamlama.
- `apps/wallpaper/src/veri/veri.test.ts`: `[::1]` URL doğrulaması, `yanit.json()` sırasında zaman aşımı, `isaretGonder` harici `AbortSignal` (önceden ve uçuş sırasında iptal), çift temel işaret satırlarının temizlenmesi, bozuk önbellek alan tipleri ve `Storage` kota hatası güvenliği eklendi.

---

## 3. Doğrulama Sonuçları

Tüm kontroller yeşil geçti:

| Kontrol             | Komut                                                   | Sonuç                                                            |
| ------------------- | ------------------------------------------------------- | ---------------------------------------------------------------- |
| Tip kontrolü        | `npm run typecheck` (`tsc -b`)                          | Başarılı (0 hata)                                                |
| Lint                | `npm run lint` (`oxlint`)                               | Başarılı (0 uyarı, 0 hata — 125 dosya)                           |
| Biçimlendirme       | `npm run format:check` (`prettier --check .`)           | Başarılı                                                         |
| Birim testleri      | `npm test` (`vitest run`)                               | **29 dosya / 348 test geçti**                                    |
| Üretim derlemesi    | `npm run build` (`panel` + `wallpaper`)                 | Başarılı (`apps/wallpaper/dist/index.html` 305.21 kB, tek dosya) |
| Helium son denetimi | `vitest` + `oxlint` + `prettier` + `tsc` + kod inceleme | Regresyon yok, onaylandı                                         |

_(Not: Yerel ortamda `deno` kurulu olmadığı için Deno Edge Function tip kontrolü çalıştırılmadı; bu dalda `supabase/` altında herhangi bir değişiklik yoktur.)_

---

## 4. Yerel Lively Zip Paketi

`.github/workflows/wallpaper-release.yml` ile birebir uyumlu yerel paket oluşturuldu ve doğrulandı:

- **Dosya yolu:** `checkpaper-wallpaper.zip` (proje kökünde; `.gitignore` içindeki `*.zip` kuralıyla git dışıdır)
- **Boyut:** 94.445 bayt
- **Arşiv içeriği (kök düzeyde 3 dosya):**
  - `index.html` (305.212 bayt → 93.610 bayt, `vite-plugin-singlefile` ile tek dosya, `ck_` gizli anahtarı içermez)
  - `LivelyInfo.json` (392 bayt, `Type: 1`, `FileName: "index.html"`)
  - `LivelyProperties.json` (441 bayt, `tema` / `cihazAnahtari` / `sunucuAdresi`)
- **Güvenlik kontrolü:** `.env` veya `.map` dosyası yok; JSON doğrulamaları temiz.

---

## 5. Kalan Notlar (Bloklayıcı Değil / Gelecek İyileştirmeler)

- `useArkaplanVerisi` ve `useDakikaDamgasi` için DOM/hook düzeyinde entegrasyon testleri (mevcut Vitest ortamı `node` olduğu için saf modül testleriyle doğrulandı).
- `ozetAl` için yaz/kış saati (DST) geçiş testi.
- `1280px` altı dar ekran genişlikleri veya çok sayıda hedefte `.bento` / `.tamamlananlar` taşma davranışı.
