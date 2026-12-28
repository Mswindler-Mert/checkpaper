# Checkpaper Android yardımcı (M5a + M5b + M6)

Telefon ve tablette arka planda çalışır; Instagram, X, TikTok ve YouTube'un ön plan oturumlarını
(`UsageStatsManager`) Supabase'e gönderir. Çift sayma yoktur: cihazlar toplam dakika değil, başlangıç-bitiş
saatli oturum gönderir; `packages/core` örtüşen aralıkları birleştirir. Gece kuralı (23:00 sonrası) ve açılış
sayısı da aynı oturumlardan `core`'da hesaplanır, Android'in ayrıca bir şey göndermesi gerekmez.

- `minSdk 28`, `targetSdk 35`, Kotlin, ek arayüz/HTTP kütüphanesi yok (`androidx.work` ve Health Connect istemcisi).
- Eşitleme: WorkManager ile 15 dakikada bir (ağ varken), açılışta (`BOOT_COMPLETED`), uygulama açılınca ve
  ana ekrandaki **Şimdi eşitle** düğmesiyle. Kalıcı bildirimli servis kullanılmaz.
- Ana ekran: eşleştirme durumu, kullanım erişimi izni + kısayol, isteğe bağlı pil kısıtlaması kısayolu, son başarılı
  eşitleme zamanı ve son hata özeti (HTTP kodu / kısa mesaj). Pil kısıtlaması zorunlu değildir: yalnızca duvar kağıdı ve
  widget'ın 15 dakikada bir anında güncellenmesini isteyenler içindir; kısıtlama açıkken veri kaybolmaz, uygulama
  açılınca eksik oturumlar gönderilir.
- Cihaz anahtarı (`ck_…`) Android Keystore (AES-256-GCM) ile şifrelenerek saklanır; ekranda yalnızca ön eki görünür.
- **Sağlık verisi (M5b):** ana ekrandaki **Sağlık verisi gönder** anahtarı varsayılan kapalıdır; yalnızca telefonda aç,
  tablette kapalı bırak. Health Connect'ten günlük toplam adım ve uyku okunur (`aggregate`; örtüşen kaynakları Health Connect
  kendi önceliğine göre ayıklar, **Health** birinci olmalı). Health Connect kurulu değilse, izin verilmemişse ya da arka planda
  okuma izni yoksa ana ekranda kısa bir not görünür; kullanım oturumu eşitlemesi bundan etkilenmez.
  Adım/uyku izni ile arka planda okuma izni ayrı düğmelerle istenir. Sistem izin penceresi açılmazsa ya da hiç görünmeden
  boş dönerse (Health Connect, izin iki kez reddedilince pencereyi göstermez) uygulama doğrudan Health Connect ayarlarını
  açar; **Health Connect ayarlarını aç** düğmesi her zaman hazırdır.
- **Limit bildirimleri (M5b):** `en_cok` (üst sınır) hedefler limitin %80'ine ulaşınca ve aşılınca bildirim gelir
  (hedef + eşik başına günde en çok bir kez). Android 13+ için bildirim izni ana ekrandan verilir.
- **Ana ekran widget'ı (M6):** ana ekrana **Widget'lar › Checkpaper** eklenir; güncel zincir uzunluğu, unvan, kalkan hakkı ve
  bugünün görünen günlük hedefleri (ilerleme çubuğu, ✓ ve renkle) gösterilir. Widget yeterince yüksekse (`>= 200dp`, büyük boyda)
  altta bugünün ve geciken görevlerin özeti (`Görevler 2/5`, en çok 3 satır, fazlası `+N daha`, gecikenler turuncu) yer alır; küçük
  boyda ya da görev yokken görünüm değişmez, hedef satırları kırpılmaz. Veri, eşleşmiş cihaz anahtarının `okuma` kapsamıyla
  `arkaplan` ucundan çekilir; 15 dakikalık eşitlemeyle ve widget'taki ⟳ düğmesiyle yenilenir (widget yerleştirilmemişse ağa
  çıkılmaz). Dokununca uygulama açılır. Hesap (`OzetHesabi.kt`, `Gorevler.kt`) `packages/core` hesabının Kotlin karşılığıdır; sapmayı
  `src/test/resources/ozet_vakalari.json` fixture'ı yakalar (beklenenler `durumOzeti` çıktısından üretilir; Kotlin testi +
  `apps/wallpaper/src/veri/android-ozet.test.ts`). Haftalık hedefler widget'ta gösterilmez.
- **Görev hatırlatmaları:** mevcut 15 dakikalık eşitlemede önbellekteki özetten karar verilir (3 saatten eski önbellekle ve
  sessiz saatlerde bildirim atılmaz; ek zamanlayıcı yoktur). Sabah `09:00–12:00` arasında açık görev varsa günde bir kez özet,
  bitmemiş görevin son tarihine 24 saatten ve 3 saatten az kala birer kez hatırlatma gönderilir (3 saat eşiğine ilk kez girildiyse
  24 saat bildirimi ayrıca gönderilmez; son tarih değişirse yeniden bildirilir). Ayarlar'dan açılıp kapatılabilir (varsayılan açık).
- **Çevrimdışı tıkla-tik kuyruğu:** manuel işaret ağ yokken ya da geçici hatada (`IOException`, 5xx, 429) cihazda sıraya alınır (en çok 20 kayıt, bugün-7..bugün+1; aynı hedef ve gün için son karar kazanır), pano ve widget bekleyen işareti hemen gösterir ve ağ gelince / 15 dakikalık eşitlemede `cihaz` ucuna toplu gönderilir. Kalıcı hata (401/403/400) kuyruğa alınmaz.
- **Tablet düzeni:** `>= 600dp` genişlikte pano iki sütun olur (solda odak + zincir, sağda hedef kartları); `>= 840dp` yatay tablette hedef kartları ikişerli sıralanır. Karar saf JVM'de `PanoYerlesimi.kt`'dedir.
- Backend: `supabase/functions/cihaz` (yazma) ve `arkaplan` (hedef okuma, `okuma` kapsamı) ve `checkpaper.android_oturum_yaz` / `android_metrik_yaz` RPC'leri.

## Derleme

Yerelde Android SDK gerekmez. `.github/workflows/android.yml` birim testlerini, `lintDebug`'ı ve
`assembleDebug`'ı çalıştırır; APK, çalıştırmanın **Artifacts** bölümünde `checkpaper-android-debug-apk` adıyla durur
(30 gün, indirmek için GitHub girişi gerekir).

Android Studio ile açmak istersen `android/` klasörünü aç (Gradle wrapper repoda yok; Studio kendisi önerir).
Sürümler: AGP 8.9.1, Kotlin 2.1.0, Gradle 8.12.1, compileSdk 36 (targetSdk 35), JDK 17.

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

Yayın iş akışı (aşağıda) debug imzasına düşmez; dört secret'tan biri eksikse hata verir.

Keystore dosyası ve parolalar **asla** repoya girmez (`*.jks` ve `*.keystore` `.gitignore`'dadır).

## Yayınlama (kalıcı APK bağlantısı)

1. `app/build.gradle.kts` içinde `versionCode` ve `versionName` değerlerini artır, `main`'e al.
2. `android-v<versionName>` etiketini at (ör. `android-v0.5.0`) ve gönder.

`.github/workflows/android-release.yml` testleri ve lint'i çalıştırır, release APK'yı keystore'unla imzalar, imzayı
doğrular ve `checkpaper-android.apk` ile `checkpaper-android.apk.sha256` dosyalarını GitHub Release'e koyar. Etiket
`versionName` ile uyuşmuyorsa ya da keystore secret'ları eksikse yayın yapılmaz. Sürüm "latest" işaretlenmez; o işaret
duvar kağıdı yayınında kalır.
