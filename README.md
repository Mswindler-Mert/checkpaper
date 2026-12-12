# Checkpaper

Günlük ve haftalık hedeflerini masaüstü arkaplanında gösteren, verileri kendisi toplayıp hedefleri
kendiliğinden tikleyen (üstünü çizen) bir sistem. Arkaplan [Lively Wallpaper](https://www.rocksdanister.com/lively/)
ile çalışır, hedefler telefondan da açılan bir web panelinden yönetilir; bütün cihazlar aynı veriyi görür.

> **Durum:** M1 (manuel veriyle çalışan web paneli, cihaz anahtarı RPC'leri, `arkaplan` Edge Function'ı ve Lively arkaplan paketi).

<!-- Ekran görüntüsü: M4 sonrası eklenecek -->

## Özellikler

- Hedef yönetimi: günlük ve haftalık hedefler, tam/bronz eşik geçmişi (eski günler bozulmaz), seçilebilir başlangıç şablonları, sıralama, sonlandırma ve manuel tik/değer girişi.
- Zincir ve kalkan: tam ve bronz halkalar, 7 kesintisiz tam günde kazanılan ve boş günleri otomatik kapatan gümüş kalkan (en çok 2 hak), kilometre taşları, ayrı haftalık zincir.
- Salt okunur Lively arkaplanı: tek dosyalık yerel paket, cihaz anahtarıyla okuma, çevrimdışı önbellek ve gün dönümünde otomatik yeniden hesaplama.
- Planlanan veri kaynakları (M2–M5): adım ve uyku (Health Connect), ders ve satranç süresi ([Heatmap](https://github.com/Mswindler-Mert/Heatmap)), sosyal medya süresi (Android + Heatmap, aralık birleşimiyle çift sayma yok), antrenman (manuel veya Hevy).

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

| Klasör           | İçerik                                                                 |
| ---------------- | ---------------------------------------------------------------------- |
| `packages/core`  | Bağımlılıksız hesaplama çekirdeği (tarayıcı, Node ve Deno'da aynı kod) |
| `apps/panel`     | React + Vite + Tailwind + TanStack Query web paneli (`base: '/'`)      |
| `apps/wallpaper` | Lively için tek dosyalık arkaplan sayfası (`vite-plugin-singlefile`)   |
| `supabase/`      | Migration'lar, RLS/M1 pgTAP testleri, Edge Functions (`arkaplan`)      |

## Gizlilik

- Buluta yalnızca hedef hesabı için gereken alanlar gider: kategori, izin listesindeki uygulama/alan adı,
  başlangıç-bitiş zamanı ve günlük toplamlar.
- Pencere başlıkları, tam URL'ler ve sayfa içerikleri **asla** gönderilmez.
- Her tablo satır düzeyinde güvenlikle (RLS) korunur: herkes yalnızca kendi verisini görür.
- Lively cihaz anahtarı yalnızca istek başlığında (`x-checkpaper-anahtar`) gönderilir; URL'ye, loglara veya çevrimdışı önbelleğe yazılmaz.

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
8. **Web paneli (Cloudflare Pages):**
   - Cloudflare Pages'te repoyu bağla.
   - Build command: `npm ci && npm run build -w @checkpaper/panel`
   - Build output directory: `apps/panel/dist` (`apps/panel/public/_headers` içindeki CSP ve güvenlik başlıkları otomatik uygulanır).
   - Environment variables: `VITE_SUPABASE_URL` ve `VITE_SUPABASE_PUBLISHABLE_KEY`.
   - (İsteğe bağlı) GitHub **Settings → Secrets and variables → Actions → Variables** altına da aynı iki açık değeri ekle ki CI `main` build kontrolü çalışsın.
9. **Arkaplan (Lively Wallpaper):**
   - GitHub Releases'ten `checkpaper-wallpaper.zip` paketini indir (ya da yerelde `npm run build -w @checkpaper/wallpaper` sonrası `apps/wallpaper/dist` içindeki üç dosyayı Lively'ye ekle).
   - Panelde **Cihazlar** sekmesinden `Lively arkaplan` türünde bir cihaz oluştur ve tek sefer gösterilen anahtarı kopyala.
   - Lively'de arkaplana sağ tık → **Customise** → **Cihaz anahtarı** alanına yapıştır. Kendi Supabase projeni kullanıyorsan **Sunucu adresi** alanına `https://<proje-ref>.supabase.co` adresini gir.

## Geliştirme

```powershell
npm ci
npm run dev:panel        # http://localhost:5173/
npm run dev:wallpaper
npm test                 # Vitest (core, panel, arkaplan handler)
npm run lint
npm run typecheck
npm run format:check
npm run build
```

RLS ve M1 veritabanı testleri (`supabase/tests`) Docker gerektirir ve CI'da çalışır; Docker varsa yerelde:
`npx supabase db start` ve `npm run db:test`.

## Lisans

[GPL-3.0-or-later](LICENSE)
