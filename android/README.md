# Checkpaper Android yardımcı (M5a)

Telefon ve tablette arka planda çalışır; Instagram, X, TikTok ve YouTube'un ön plan oturumlarını
(`UsageStatsManager`) Supabase'e gönderir. Çift sayma yoktur: cihazlar toplam dakika değil, başlangıç-bitiş
saatli oturum gönderir; `packages/core` örtüşen aralıkları birleştirir. Gece kuralı (23:00 sonrası) ve açılış
sayısı da aynı oturumlardan `core`'da hesaplanır, Android'in ayrıca bir şey göndermesi gerekmez.

- `minSdk 28`, `targetSdk 35`, Kotlin, ek arayüz/HTTP kütüphanesi yok (yalnızca `androidx.work`).
- Eşitleme: WorkManager ile 15 dakikada bir (ağ varken), açılışta (`BOOT_COMPLETED`), uygulama açılınca ve
  ana ekrandaki **Şimdi eşitle** düğmesiyle. Kalıcı bildirimli servis kullanılmaz.
- Ana ekran: eşleştirme durumu, kullanım erişimi izni + kısayol, pil kısıtlaması kısayolu, son başarılı
  eşitleme zamanı ve son hata özeti (HTTP kodu / kısa mesaj).
- Cihaz anahtarı (`ck_…`) Android Keystore (AES-256-GCM) ile şifrelenerek saklanır; ekranda yalnızca ön eki görünür.
- Backend: `supabase/functions/cihaz` ve `checkpaper.android_oturum_yaz` / `android_metrik_yaz` RPC'leri.

## Derleme

Yerelde Android SDK gerekmez. `.github/workflows/android.yml` birim testlerini, `lintDebug`'ı ve
`assembleDebug`'ı çalıştırır; APK, çalıştırmanın **Artifacts** bölümünde `checkpaper-android-debug-apk` adıyla durur.

Android Studio ile açmak istersen `android/` klasörünü aç (Gradle wrapper repoda yok; Studio kendisi önerir).
Sürümler: AGP 8.7.3, Kotlin 2.1.0, Gradle 8.10.2, JDK 17.

## İmza (kendi keystore'un)

GitHub **Settings → Secrets and variables → Actions → Secrets** altında dört secret tanımlıysa APK kendi
keystore'unla imzalanır ve yeni sürümler eskisinin üstüne kurulur; tanımlı değilse standart debug imzasına
düşülür (güncellemek için önce eskisini kaldırman gerekir):

| Secret                      | İçerik                                     |
| --------------------------- | ------------------------------------------ |
| `ANDROID_KEYSTORE_BASE64`   | `.jks` dosyasının base64 metni (tek satır) |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore parolası                          |
| `ANDROID_KEY_ALIAS`         | Anahtar takma adı (ör. `checkpaper`)       |
| `ANDROID_KEY_PASSWORD`      | Anahtar parolası                           |

Keystore dosyası ve parolalar **asla** repoya girmez (`*.jks` ve `*.keystore` `.gitignore`'dadır).
