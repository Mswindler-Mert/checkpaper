# Checkpaper

Günlük ve haftalık hedeflerini masaüstü arkaplanında gösteren, verileri kendisi toplayıp hedefleri
kendiliğinden tikleyen (üstünü çizen) bir sistem. Arkaplan [Lively Wallpaper](https://www.rocksdanister.com/lively/)
ile çalışır, hedefler telefondan da açılan bir web panelinden yönetilir; bütün cihazlar aynı veriyi görür.

> **Durum:** M6 (M1-M4 panel ve arkaplan, Chess.com / Hevy `cekici`, Android yardımcı: uygulama oturumları, açılış sayısı, Health Connect adım/uyku, limit bildirimleri; M6: haftalık özet kartı ve telefon widget'ı).

<!-- Ekran görüntüsü: M4 sonrası eklenecek -->

## Özellikler

- Hedef yönetimi: günlük ve haftalık hedefler, tam/bronz eşik geçmişi (eski günler bozulmaz), seçilebilir başlangıç şablonları, sıralama, sonlandırma ve manuel tik/değer girişi.
- Görevler: hedeflerden ayrı işler; gün/hafta planı, son tarih, günlük/haftalık tekrar, tahmini süre, zorluk, iş bazlı ilerleme ve açıklamalı kısımlar (zinciri etkilemez); arkaplan ve telefonda da görünür.
- Zincir ve kalkan: tam ve bronz halkalar, 7 kesintisiz tam günde kazanılan ve boş günleri otomatik kapatan gümüş kalkan (en çok 2 hak), kilometre taşları, ayrı haftalık zincir.
- Lively arkaplanı: tek dosyalık yerel paket, cihaz anahtarıyla okuma, çevrimdışı önbellek ve gün dönümünde otomatik yeniden hesaplama. Hedef kartına tıklayarak elle işaret girilebilir (Lively'de **Duvar kağıdı girişi: Fare** açık olmalı; eski, yalnızca okuyan anahtarlar için panelden yeni anahtar üret). Hedef ekleme ve düzenleme panelden yapılır.
- Veri kaynakları: ders ve satranç süresi ([Heatmap](https://github.com/Mswindler-Mert/Heatmap) oturumları), Chess.com oyun sayısı (`satranc_oyun`, herkese açık API), antrenman (manuel tik veya Hevy Pro API, "sıradaki antrenman" Push → Pull → Bacak).
- Android yardımcı (M5a): Instagram, X, TikTok ve YouTube için uygulama oturumları ve açılış sayısı (UsageStats), Heatmap oturumlarıyla aralık birleşimi (çift sayma yok). M5b: adım ve uyku (Health Connect, varsayılan kapalı), `en_cok` hedefler için %80 ve aşım bildirimi. M6: ana ekran widget'ı (güncel zincir + bugünkü günlük hedefler, periyodik eşitlemeyle ve elle yenilenir).
- Haftalık özet kartı (M6): panelde **Haftalık özet** sekmesi; seçilen haftanın halkaları, zinciri ve hedef özeti Instagram story boyutunda (1080×1920) çizilir, PNG olarak indirilir ya da paylaşılır. Çizim tarayıcıda olur, hiçbir yere yüklenmez.
- Yedek: panelde **Ayarlar → Yedeği indir** bütün verini tek JSON dosyası olarak indirir (bkz. [Yedek](#yedek)).

## Mimari

```
[Heatmap (PC)] ---->  SUPABASE  <---- [Android yardımcı]
                   Postgres + RLS
                   (checkpaper şeması)
                         |
          +--------------+--------------+
          |                             |
 Web panel (Cloudflare Pages)   Arkaplan (Lively paketi)
```

| Klasör           | İçerik                                                                        |
| ---------------- | ----------------------------------------------------------------------------- |
| `packages/core`  | Bağımlılıksız hesaplama çekirdeği (tarayıcı, Node ve Deno'da aynı kod)        |
| `apps/panel`     | React + Vite + Tailwind + TanStack Query web paneli (`base: '/'`)             |
| `apps/wallpaper` | Lively için tek dosyalık arkaplan sayfası (`vite-plugin-singlefile`)          |
| `supabase/`      | Migration'lar, pgTAP testleri, Edge Functions (`arkaplan`, `cekici`, `cihaz`) |
| `android/`       | Kotlin Android yardımcı (UsageStats oturumları, WorkManager eşitleme)         |

## Gizlilik

- Buluta yalnızca hedef hesabı için gereken alanlar gider: kategori, izin listesindeki uygulama/alan adı,
  başlangıç-bitiş zamanı ve günlük toplamlar.
- Pencere başlıkları, tam URL'ler ve sayfa içerikleri **asla** gönderilmez.
- Her tablo satır düzeyinde güvenlikle (RLS) korunur: herkes yalnızca kendi verisini görür.
- Android yardımcı yalnızca izin listesindeki dört uygulamanın (Instagram, X, TikTok, YouTube) ön plan zamanlarını okur; başka uygulama, içerik veya pencere bilgisi okunmaz. Cihaz anahtarı Android Keystore ile şifreli saklanır.
- Lively cihaz anahtarı yalnızca istek başlığında (`x-checkpaper-anahtar`) gönderilir; URL'ye, loglara veya çevrimdışı önbelleğe yazılmaz.

## Yedek

Panelde **Ayarlar → Yedeği indir**, `checkpaper-yedek-YYYY-AA-GG.json` dosyasını indirir. Dosyada ayarlar, hedefler,
hedef sürümleri (eşik geçmişi), görevler, işaretler, günlük metrikler ve tarih sınırı olmadan bütün oturumlar bulunur;
`surum` alanı dosya biçiminin numarasıdır.

- **Geri yükleme yok:** panel bu dosyayı henüz içeri alamaz. Yedek, verinin sende de bir kopyası olsun diyedir;
  yanlışlıkla silinen bir hedef dosyadan elle bakılarak yeniden oluşturulur.
- Hesap kimliği, cihaz adları, cihaz anahtarları ve anahtar özetleri dosyaya girmez. Oturumlardaki `cihaz_id` yalnızca
  hangi oturumların aynı cihazdan geldiğini gösterir.
- Dosya şifresizdir ve kullanım geçmişini içerir; herkese açık bir yere koyma.

## Kendi Checkpaper'ını kur

Her kullanıcı kendi ücretsiz Supabase projesini ve Cloudflare Pages dağıtımını kullanabilir.

1. [supabase.com](https://supabase.com) üzerinde bir proje aç (ya da mevcut bir projeyi kullan; tablolar ayrı
   `checkpaper` şemasına kurulur ve başka tablolara dokunmaz). `pgcrypto` eklentisinin `extensions` şemasında etkin olduğunu doğrula.
2. Bu repoyu fork'la ve klonla, `npm ci` çalıştır.
3. `.env.example` dosyasını `.env.local` olarak kopyala; Project URL ve publishable key değerlerini gir.
4. Şemayı kur (paylaşılan projede `db push --remote` öncesi her zaman `--dry-run` çıktısını kontrol et):
   ```powershell
   npx supabase login
   npx supabase link --project-ref <proje-ref>
   npx supabase db push --remote --dry-run
   npx supabase db push --remote
   ```
5. Supabase panelinde **Project Settings → Data API → Exposed schemas** alanına `checkpaper` ekle
   (şema oluşturulduktan **sonra**).
6. Supabase **Authentication** ayarları:
   - E-posta + şifre ile kendi hesabını oluştur (kişisel kullanım için "Allow new users to sign up" ayarını kapatman veya e-posta onayını açman önerilir).
   - **URL Configuration → Redirect URLs** listesine panel adresini (`https://<proje>.pages.dev/**` ve yerel geliştirme için `http://localhost:5173/**`) ekle; paylaşılan projede mevcut yönlendirmeleri silme.
7. Arkaplan Edge Function'ını yerelden dağıt (CI'da Supabase secret tutulmaz):
   ```powershell
   npx supabase functions deploy arkaplan --no-verify-jwt
   ```
   _(Not: Yeni Supabase API anahtarı modelinde fonksiyon ortamında `SUPABASE_SERVICE_ROLE_KEY` değişkeninin hazır olduğunu ilk dağıtımda doğrula.)_
8. **Chess.com ve Hevy çekicisi (isteğe bağlı, M3):** `cekici` fonksiyonu 15 dakikada bir pg_cron + pg_net ile
   tetiklenir. Hiçbir sır migration'a girmez; hepsi Supabase secrets ve Vault'ta durur.
   1. Rastgele bir gizli değer üret (en az 16 karakter) ve fonksiyona tanıt:
      ```powershell
      npx supabase secrets set CEKICI_CRON_SECRET=<rastgele-gizli>
      npx supabase functions deploy cekici --no-verify-jwt
      ```
   2. Aynı değeri ve fonksiyon adresini Vault'a yaz (Supabase SQL editörü, repoya girmez):
      ```sql
      select vault.create_secret('https://<proje-ref>.supabase.co/functions/v1/cekici', 'checkpaper_cekici_url');
      select vault.create_secret('<CEKICI_CRON_SECRET ile aynı değer>', 'checkpaper_cekici_gizli');
      ```
      `checkpaper_cekici_15dk` cron işi migration ile kurulur (`select * from cron.job` ile doğrula); Vault
      değerleri yokken işlem yapmadan atlar.
   3. **Chess.com:** panelde **Ayarlar → Chess.com kullanıcı adı** alanını doldur. Oynanan oyun sayısı
      `satranc_oyun` metriğine yazılır (`satranc_dk` yalnızca Heatmap oturumlarından gelir, çift sayım olmaz).
   4. **Hevy (Pro gerekir, varsayılan kapalı):** `npx supabase secrets set HEVY_API_KEY=<anahtar> HEVY_USER_ID=<auth kullanıcı uuid>`
      ve panelde **Ayarlar → Hevy senkronu** kutusunu aç. Paylaşılan projede yalnızca `HEVY_USER_ID` hesabı
      için Hevy çağrılır; başka bir hesap kutuyu açsa bile veri çekilmez.
   5. Geriye dönük doldurma (ilk kurulum): `cekici`'yi `{"geriGun": 30}` gövdesiyle bir kez elle çağır (en çok 35 gün).
9. **Web paneli (Cloudflare Pages):**
   - Cloudflare Pages'te repoyu bağla.
   - Build command: `npm ci && npm run build -w @checkpaper/panel`
   - Build output directory: `apps/panel/dist` (`apps/panel/public/_headers` içindeki CSP ve güvenlik başlıkları otomatik uygulanır).
   - Environment variables: `VITE_SUPABASE_URL` ve `VITE_SUPABASE_PUBLISHABLE_KEY`.
   - (İsteğe bağlı) GitHub **Settings → Secrets and variables → Actions → Variables** altına da aynı iki açık değeri ekle ki CI `main` build kontrolü çalışsın.
10. **Arkaplan (Lively Wallpaper):**

- GitHub Releases'ten `checkpaper-wallpaper.zip` paketini indir (ya da yerelde `npm run build -w @checkpaper/wallpaper` sonrası `apps/wallpaper/dist` içindeki dört dosyayı Lively'ye ekle). Yeni zip eskisini güncellemez, yanına ayrı bir kopya ekler; yeni kopyaya cihaz anahtarını girip çalıştığını görünce eskisini Lively'den sil.
- Panelde **Cihazlar** sekmesinden `Lively arkaplan` türünde bir cihaz oluştur ve tek sefer gösterilen anahtarı kopyala.
- Lively'de arkaplana sağ tık → **Customise** → **Cihaz anahtarı** alanına yapıştır. Kendi Supabase projeni kullanıyorsan **Sunucu adresi** alanına `https://<proje-ref>.supabase.co` adresini gir.

11. **Android yardımcı (telefon ve tablet, M5a):**
    1. `cihaz` fonksiyonunu dağıt (migration'dan sonra): `npx supabase functions deploy cihaz --no-verify-jwt`.
    2. Panelde **Cihazlar** sekmesinden her cihaz için `Android yardımcı` türünde ayrı bir cihaz oluştur ve anahtarı kopyala.
    3. [Android sürümlerinden](https://github.com/Mswindler-Mert/CheckPaper/releases?q=android-v) en yenisini aç,
       `checkpaper-android.apk` dosyasını telefona indirip kur (GitHub girişi gerekmez; `checkpaper-android.apk.sha256`
       dosyanın özetidir). Henüz sürüm yoksa ya da ara derleme istersen **Actions → Android** çalıştırmasının
       `checkpaper-android-debug-apk` çıktısını kullan. Kendi fork'unda yayınlamak için: [android/README.md](android/README.md).
    4. Uygulamada Supabase proje adresini ve anahtarı yapıştır, **Kullanım erişimini** aç, Samsung pil kısıtlamasını kapat.
    5. İsteğe bağlı (M5b): yalnızca telefonda **Sağlık verisi gönder** anahtarını aç ve Health Connect izinlerini ver; limit bildirimleri için bildirim iznini ver.
    6. İsteğe bağlı (M6): ana ekranı uzun basıp **Widget'lar › Checkpaper**'ı ekle. Eşleşmiş cihazın `okuma` kapsamını kullanır; ek kurulum yok.

## Geliştirme

```powershell
npm ci
npm run dev:panel        # http://localhost:5173/
npm run demo             # örnek veriyle, hesap ve ağ olmadan: http://localhost:5183/
npm run dev:wallpaper
npm test                 # Vitest (core, panel, arkaplan ve cihaz handler)
npm run lint
npm run typecheck
npm run format:check
npm run build
```

RLS ve veritabanı testleri (`supabase/tests`) Docker gerektirir ve CI'da çalışır; Docker varsa yerelde:
`npx supabase db start` ve `npm run db:test`.

Android testleri ve APK derlemesi yerelde Android SDK gerektirmez, GitHub Actions'ta (`android.yml`) çalışır.

## Lisans

[GPL-3.0-or-later](LICENSE)
