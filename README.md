# Checkpaper

Günlük ve haftalık hedeflerini masaüstü arkaplanında gösteren, verileri kendisi toplayıp hedefleri
kendiliğinden tikleyen (üstünü çizen) bir sistem. Arkaplan [Lively Wallpaper](https://www.rocksdanister.com/lively/)
ile çalışır, hedefler telefondan da açılan bir web panelinden yönetilir; bütün cihazlar aynı veriyi görür.

> **Durum:** M0 (kurulum). Panelde yalnızca giriş/çıkış var, arkaplan bir yer tutucu.

<!-- Ekran görüntüsü: M1 sonrası eklenecek -->

## Özellikler (planlanan)

- Hedef kartları: ilerleme çubuğu (ör. 7.340 / 10.000), tamamlanınca üstü çizilir.
- "Yolunda mısın" rengi: yeşil, turuncu, kırmızı.
- Zincir: tam ve bronz halkalar, otomatik kullanılan gümüş kalkan, kilometre taşları.
- GitHub tarzı yıllık ızgara.
- Kaynaklar: adım ve uyku (Health Connect), ders ve satranç süresi ([Heatmap](https://github.com/Mswindler-Mert/Heatmap)),
  sosyal medya süresi (Android + Heatmap), antrenman (manuel veya Hevy).
- Cihazlar arası çift sayma yok: oturumlar aralık birleşimiyle toplanır.

## Mimari

```
[Heatmap (PC)] ---->  SUPABASE  <---- [Android yardımcı]
                   Postgres + RLS
                   (checkpaper şeması)
                         |
          +--------------+--------------+
          |                             |
   Web panel (GitHub Pages)     Arkaplan (Lively paketi)
```

| Klasör           | İçerik                                                                 |
| ---------------- | ---------------------------------------------------------------------- |
| `packages/core`  | Bağımlılıksız hesaplama çekirdeği (tarayıcı, Node ve Deno'da aynı kod) |
| `apps/panel`     | React + Vite + Tailwind web paneli                                     |
| `apps/wallpaper` | Lively için tek dosyalık arkaplan sayfası                              |
| `supabase/`      | Migration'lar, RLS testleri (pgTAP), Edge Functions                    |

## Gizlilik

- Buluta yalnızca hedef hesabı için gereken alanlar gider: kategori, izin listesindeki uygulama/alan adı,
  başlangıç-bitiş zamanı ve günlük toplamlar.
- Pencere başlıkları, tam URL'ler ve sayfa içerikleri **asla** gönderilmez.
- Her tablo satır düzeyinde güvenlikle (RLS) korunur: herkes yalnızca kendi verisini görür.

## Kendi Checkpaper'ını kur

Her kullanıcı kendi ücretsiz Supabase projesini kullanır.

1. [supabase.com](https://supabase.com) üzerinde bir proje aç (ya da mevcut bir projeyi kullan; tablolar ayrı
   `checkpaper` şemasına kurulur ve başka tablolara dokunmaz).
2. Bu repoyu fork'la ve klonla, `npm ci` çalıştır.
3. `.env.example` dosyasını `.env.local` olarak kopyala; Project URL ve publishable key değerlerini gir.
4. Şemayı kur:
   ```powershell
   npx supabase login
   npx supabase link --project-ref <proje-ref>
   npx supabase db push --remote --dry-run
   npx supabase db push --remote
   ```
5. Supabase panelinde **Project Settings → Data API → Exposed schemas** alanına `checkpaper` ekle
   (şema oluşturulduktan **sonra**).
6. GitHub'da **Settings → Pages → Source: GitHub Actions** seç; **Settings → Secrets and variables → Actions →
   Variables** altına `VITE_SUPABASE_URL` ve `VITE_SUPABASE_PUBLISHABLE_KEY` ekle. `vite.config.ts` içindeki
   `base` değerini repo adına göre değiştir.
7. Arkaplan: `npm run build` sonrası `apps/wallpaper/dist` klasörünü Lively'ye ekle (M1'de hazır zip gelecek).

## Geliştirme

```powershell
npm ci
npm run dev:panel        # http://localhost:5173/checkpaper/
npm run dev:wallpaper
npm test                 # Vitest (packages/core)
npm run lint
npm run typecheck
npm run format:check
npm run build
```

RLS testleri (`supabase/tests`) Docker gerektirir ve CI'da çalışır; Docker varsa yerelde:
`npx supabase db start` ve `npm run db:test`.

## Lisans

[GPL-3.0-or-later](LICENSE)
