# CLAUDE.md — Checkpaper

Bu dosya, Claude Code ile bu projede çalışırken izlenecek planı ve kuralları içerir.
Proje adı: **Checkpaper** (check + wallpaper). Şimdilik bu adla ilerleniyor, ileride değişebilir.

## 1. Amaç

Günlük ve haftalık hedeflerimi tek yerde gösteren, verileri kendisi çekip hedefleri
kendiliğinden tikleyen (üstünü çizen) bir sistem:

- Windows masaüstü arkaplanında (Lively Wallpaper) widget gibi durur, uygulama açmaya gerek kalmaz.
- Telefondan ve PC'den aynı veriyi gösterir; hedefler telefondan da eklenip değiştirilebilir.
- Veriler: adım ve uyku (Health Connect, Android), antrenman (Hevy veya manuel), ders/aktif süre (Heatmap),
  satranç çalışması (Chess Coach, Heatmap üzerinden), sosyal medya süresi (Android + Heatmap).

## 2. Kesinleşen kararlar

- Arkaplan aracı: **Lively Wallpaper** (ücretsiz, açık kaynak, web sayfasını arkaplan yapar,
  tam ekran uygulama/oyunda tamamen durur). Başka kullanıcılar da indirebilsin.
- Tek doğruluk kaynağı: **Supabase** (ücretsiz plan). Her cihaz veriyi buluta yazar, her ekran
  buluttan okur. Veri cihazda kalmaz; telefonda, tablette ve PC'de aynı sayılar görünür.
- **Supabase projesi Heatmap ile paylaşılır.** Checkpaper'ın tüm tabloları ayrı **`checkpaper` şemasında**
  durur; Heatmap'in `public` tablolarına dokunulmaz. Giriş Heatmap hesabıyla aynıdır (e-posta + şifre).
- **Her tabloda `user_id` + RLS** (`user_id = auth.uid()`). Projede Heatmap arkadaşlarının da hesabı var;
  "girişli herkes" diye yazılmış bir politika veriyi onlara açar.
- **Self-host modeli:** repoyu kullanmak isteyen herkes kendi ücretsiz Supabase projesini kurar (README).
  Kod, projenin paylaşılıp paylaşılmadığından bağımsız çalışır.
- Telefon ve tablet: ikisi de Samsung Android. Tek bir Android yardımcı uygulaması ikisinde de çalışır.
- Sosyal medya süresi web'den kazınmayacak (Instagram koşulları otomatik veri toplamayı yasaklar).
  Süre her cihazda yerel olarak ölçülür, buluta zaman aralığı olarak gönderilir.
- **Çift sayma yok:** cihazlar toplam dakika değil, başlangıç-bitiş saatli oturum gönderir.
  Aynı uygulamanın farklı cihazlardaki oturumları birleştirilir (aralık birleşimi); örtüşen süre bir kez sayılır.
- Zincir mantığı Heatmap ile aynıdır (bkz. Bölüm 6). Seri tek tanımla hesaplanır: tam + bronz + kalkan.
  Fark: Checkpaper'da kalkan **otomatik** kullanılır.
- Hevy: şimdilik panelden tek tıkla manuel işaretleme (ör. "Push 1 yapıldı"). Pro alınırsa API eklenir.
- Adım ve uyku: **Health Connect** (Android yardımcı). Google Health API / Google OAuth kullanılmaz.
- Chess Coach'a Supabase eklenmeyecek; satranç süresi Heatmap'in site tespitiyle ölçülür.
- Repo açık kaynak (**GPL-3.0**), adı `checkpaper`, panel ayrı origin izolasyonu için **Cloudflare Pages** (`*.pages.dev`) üzerinde yayınlanır.
  Hiçbir anahtar, token veya kişisel veri repoya girmez.
- **Gün sınırı ayarlanabilir, varsayılan 04:00.** Gece 00:00-04:00 arasındaki oturumlar (ders, satranç,
  sosyal medya) önceki güne yazılır. Heatmap'te de aynı ayar (`gun_baslangici`) kullanılır, iki proje aynı günü sayar.
- **Gece taşması (varsayılan kapalı, `gece_tasmasi_baslangic`).** Seçilen tarihten sonra, gün sınırını kesintisiz geçen
  ders bloğu başladığı güne yazılır: aralar en çok 45 dk (dahil), en geç 07:00. Bloğu yalnızca `ders` uzatır; kayan
  sınır `ders` ve `satranc` süresine uygulanır, sosyal medya, gece kuralı, adım ve uyku saatte kalır. Blok sürerken
  "bugün" dündür (elle işaretler de düne yazılır). Kural üç yerde yazılıdır ve birlikte değişir: `packages/core/src/tasma.ts`,
  Android `GeceTasmasi.kt`, Heatmap `gun.py`. Üçü de `android/app/src/test/resources/tasma_vakalari.json` ile sınanır
  (Heatmap'teki kopya `tests/tasma_vakalari.json`; eşitliği ekosistem-doctor denetler).
- Hesaplanmış sonuçlar (gün durumu, halkalar) veritabanında **önbelleklenmez**; `packages/core` her okumada
  ham veriden hesaplar. Saklanan tek "geçmiş" hedef eşikleridir (`goal_versions`).

## 3. Mimari

```
                 [Hevy API (Pro alınırsa)] [Chess.com API]
                            \                /
                 Supabase Edge Functions (zamanlanmış, ~15 dk)
                                   |
[Heatmap (PC)] ----------->  SUPABASE  <----------- [Android yardımcı (telefon, tablet)]
 ders, satranç, site          Postgres              uygulama oturumları,
 oturumları (kullanıcı JWT)   checkpaper şeması     Health Connect günlük toplamları
                                   |                (cihaz anahtarı + Edge Function)
                    +--------------+--------------+
                    |                             |
         Web panel (Cloudflare Pages)  Arkaplan (Lively yerel paketi)
         hedef ekle/düzenle,          kartlar, ilerleme, zincir
         manuel tik                   (okuma + tik, cihaz anahtarı)
```

### Bileşenler

| Bileşen | Teknoloji | Görev |
|---|---|---|
| `packages/core` | TypeScript, bağımlılıksız saf fonksiyonlar, import'lar `.ts` uzantılı (Deno uyumu) | Gün anahtarı, aralık birleşimi, hedef değerlendirme, zincir/kalkan, "yolunda mısın" hesabı. Panel, arkaplan ve Edge Functions aynı kodu kullanır. |
| `apps/panel` | React + TypeScript + Vite + Tailwind (Chess Coach ile aynı yığın) | Hedef CRUD, manuel tik, geçmiş, ayarlar, cihaz anahtarları. Cloudflare Pages'te (`*.pages.dev`, ayrı origin) yayınlanır, telefonda da açılır (PWA). |
| `apps/wallpaper` | Ayrı küçük Vite build (`base: './'`) | Lively'de çalışan arkaplan; veriyi okur, hedefler tıklanarak işaretlenebilir (hedef düzenleme panelde). **Lively yerel paketi** olarak dağıtılır (GitHub Releases'te zip: `index.html` + `LivelyInfo.json` + `LivelyProperties.json` + `thumbnail.jpg`; başlığa sürümü yayın iş akışı etiketten yazar). Son durumu önbelleğe alır, internet yokken onu gösterir. |
| `supabase/` | Postgres (`checkpaper` şeması), RLS, Edge Functions (Deno/TS), pg_cron, migration'lar, pgTAP testleri | Veri, yetki, entegrasyonlar, veri alım uçları. |
| Heatmap senkronu | Heatmap reposunda (Python), `bulut.py` genişletilir | İsteğe bağlı, **ayrı açık onay ayarıyla**. Aynı Supabase projesine kullanıcının kendi JWT'siyle `checkpaper.sessions`'a yazar. Sadece başlangıç, bitiş, kategori ve **izin listesindeki** alan adları (instagram.com, x.com, Chess Coach…) gider; diğer siteler yalnızca kategori olarak gider. **Pencere başlıkları ve tam URL asla gönderilmez.** |
| `android/` | Kotlin | UsageStatsManager olaylarından uygulama oturumları; Health Connect'ten günlük adım/uyku toplamları. İleride bildirimler ve telefon widget'ı. |

### Kimlik doğrulama ve güvenlik

- Panel herkese açık bir adreste durduğu için **Supabase Auth** (e-posta + şifre) ve tüm tablolarda **RLS** zorunlu.
  `anon` rolünün `checkpaper` şemasında hiçbir izni yoktur.
- Bileşik yabancı anahtarlar (`(goal_id, user_id)`, `(cihaz_id, user_id)`) başkasının hedefine/cihazına
  satır bağlanmasını şema düzeyinde engeller.
- Cihazlar (Android, Lively sayfası) için `devices` tablosunda cihaz başına anahtar: `ck_<önek>_<gizli>`,
  32 bayt rastgele; veritabanında sadece önek ve SHA-256 hash'i tutulur. Anahtarın kapsamı (`okuma`,
  `oturum_yazma`, `metrik_yazma`) ve iptali vardır. `anahtar_hash` sütunu istemciye kapalıdır, `devices`'a
  doğrudan ekleme yapılamaz; anahtarı sunucu (RPC) üretir ve bir kez gösterir. Cihazlar Edge Function üzerinden yazar/okur.
- Heatmap cihaz anahtarı kullanmaz; kullanıcının kendi oturumuyla (JWT) ve RLS altında yazar.
- Lively sayfasının anahtarı URL'ye yazılmaz; `LivelyProperties.json` ile Lively'nin
  "Customise" menüsünden girilir (Lively bunu diske kaydeder) ve istek başlığında gönderilir.
  Bu menü yerel pakette çalışır; arkaplan URL olarak eklenmez.
- Hevy API anahtarı ve diğer sırlar sadece Supabase secrets'ta durur. Ön yüz koduna, repoya ve CI'a girmez.
  CI'da Supabase secret'ı yoktur; migration ve fonksiyonlar yerelden gönderilir. Build'in ihtiyaç duyduğu
  URL ve publishable key herkese açık değerlerdir, GitHub'da *variable* olarak durur.
  `.env.example` dosyası değersiz örneklerle tutulur.

## 4. Veri kaynakları

| Kaynak | Nasıl | Not |
|---|---|---|
| Adım, uyku | Health Connect (Android yardımcı) | Kayıtlar tek tek toplanmaz; **aggregate API** kullanılır (`aggregate` / `aggregateGroupByPeriod`, ör. `StepsRecord.COUNT_TOTAL`, `SleepSessionRecord.SLEEP_DURATION_TOTAL`). Örtüşen kaynakları (adım: Health, telefon, Fit, Hevy, Strava; uyku: Health, Fit, Samsung Health) Health Connect kendi kaynak önceliğine göre ayıklar; öncelik listesinde **Health birinci** (telefonda ayarlanır). Buluta günlük toplam gider (`daily_metrics`, `kaynak = 'health_connect'`). |
| Antrenman | Manuel tik; Pro alınırsa Hevy API (`api-key` başlığı) | Haftalık antrenman sayısı + son rutin (sıradaki gün: Push/Pull/Bacak). |
| Ders/aktif süre | Heatmap senkronu | Heatmap'in kendi sınıflandırması kullanılır. |
| Satranç çalışması | Heatmap senkronu (`mswindler-mert.github.io/Chess-Coach` alan adı = satranç) | `satranc_dk` yalnızca Heatmap'ten gelir. Chess.com herkese açık API'den oynanan oyun sayısı ayrı `satranc_oyun` (adet) metriğine yazılır (çift sayım olmaz). |
| Sosyal medya | Android yardımcı + Heatmap (instagram.com, x.com, tiktok.com...) | Aralık birleşimiyle toplanır. Açılış sayısı da Android olaylarından çıkar. Paket adı ↔ alan adı eşlemesi (`com.instagram.android` = `instagram.com`) `core` içinde statik listede. |

## 5. Veri modeli (`checkpaper` şeması)

Her tabloda `user_id` (varsayılan `auth.uid()`) ve sahiplik RLS'i vardır. Ayrıntı: `supabase/migrations/`.

- `ayarlar`: user_id (PK), gun_baslangici (04:00), uyanik_baslangic (08:00), uyanik_bitis (24:00),
  gece_baslangici (23:00), saat_dilimi (`Europe/Istanbul`), chess_com_kullanici (boş = kapalı),
  hevy_etkin (varsayılan `false`), gece_tasmasi_baslangic (tarih, boş = kapalı)
- `goals`: id, baslik, metrik, periyot (`gunluk` / `haftalik`), yon (`en_az` / `en_cok`),
  sira, arkaplanda_goster, bitis_tarihi (durdurulan hedefin son geçerli günü; geçmiş halkalar korunur; kimlik alanları `metrik`, `periyot`, `yon` sonradan değiştirilemez)
- `goal_versions`: goal_id, gecerli_baslangic, tam_esik, bronz_esik, aktif_gunler (ISO 1-7).
  Eşik değişikliği yeni sürüm açar; her gün o gün geçerli sürümle değerlendirilir, geçmiş bozulmaz.
- `gorevler`: id, baslik, is_adi, aciklama, gun, hafta (yalnızca pazartesi; `gun` ile birlikte dolu olamaz),
  son_tarih, tahmini_dk, zorluk (`kolay` / `orta` / `zor`), tekrar (`gunluk` / `haftalik`, boş = tekrar yok;
  bitince `BEFORE UPDATE` tetikleyicisi bir sonraki kopyayı açar ve biten satırda `tekrar`'ı sıfırlar), yapildi.
  Hedeflerden ayrı işlerdir; zinciri, halkaları ve kalkanı hiç etkilemez. `cihaz_okuma_verisi` `aciklama` hariç
  bitmemişleri ve son 8 günde bitenleri arkaplana ve Android'e gönderir.
- `sessions`: cihaz_id, kaynak_oturum_id (tekrar koruması: `unique(cihaz_id, kaynak_oturum_id)`, upsert),
  kategori (`ders` / `satranc` / `sosyal` / `diger`), uygulama (paket adı veya alan adı, izin listesindekiler),
  baslangic, bitis
- `daily_metrics`: tarih, metrik, kaynak (`health_connect` / `hevy` / `chess_com`), deger
- `manual_marks`: goal_id, tarih, deger, not
- `devices`: ad, tur (`heatmap` / `android` / `lively`), kapsam, anahtar_onek, anahtar_hash, son_gorulme, iptal_edildi.
  İptal tek yönlüdür: `iptal_edildi` sunucu saatiyle yazılır, sonra değiştirilemez ve boşaltılamaz. Geçmiş oturumların kaskadla silinmemesi için istemciden cihaz silme (`delete`) kapalıdır; yalnızca iptal edilir.
- `izinli_uygulamalar`: `sessions.uygulama` için izin listesi (yabancı anahtar). Kullanıcı verisi olmadığı için
  `user_id` kuralının tek istisnasıdır; istemci rolleri erişemez, yeni uygulama migration'la eklenir.
  `sessions.kaynak_oturum_id` yalnızca UUID ya da hex hash olabilir.
- Şemadaki fonksiyonların EXECUTE izni varsayılan olarak kapalıdır; panelin çağıracakları için açıkça `grant` yazılır.
- İlk `db push --remote`'a kadar ilk migration düzenlenebilir; push'tan sonra her değişiklik yeni bir migration'dır.

Metrik örnekleri: `adim`, `uyku_dk`, `ders_dk`, `satranc_dk`, `antrenman_sayisi`,
`sosyal_dk` (kategori toplamı), `instagram_dk`, `sosyal_gece_dk` (23:00 sonrası), `satranc_oyun` (Chess.com),
`antrenman_push` / `antrenman_pull` / `antrenman_bacak` (Hevy başlığından çıkan tür sayacı; hedef metriği değil).

## 6. Hesaplama kuralları

### Aralık birleşimi
Bir metrik için o günün tüm oturumları (bütün cihazlardan) sıralanır, örtüşen ve bitişik aralıklar
birleştirilir, toplam süre birleşimden hesaplanır. Saf fonksiyon, kapsamlı birim testli.

### Hedef değerlendirme
- `en_az` hedef: deger >= tam_esik → tam; deger >= bronz_esik → bronz.
- `en_cok` hedef (sosyal medya): deger <= tam_esik → tam; deger <= bronz_esik → bronz.
- Haftalık hedefler pazartesi-pazar haftasında değerlendirilir ve onların da bronz eşiği vardır
  (ör. haftada 4 antrenman tam, 3 bronz).
- Bir gün için o hedefin manuel değeri varsa otomatik değeri geçersiz kılar (çift sayım olmaz).
- Her gün, o gün geçerli `goal_versions` satırıyla değerlendirilir.

### Zincir (Heatmap ile aynı kurallar, kalkan otomatik)
- **Gün halkası:** o günün tüm aktif günlük hedefleri en az bronzsa bronz, hepsi tamsa tam.
- **Aktif günlük hedefi olmayan gün nötrdür:** zinciri ne uzatır ne kırar.
- **Gümüş kalkan:** kesintisiz her 7 tam halka 1 kalkan kazandırır. Bronz ve kalkan günü tam sayılmaz,
  7'lik bloğu sıfırlar. Hak hiçbir zaman 2'yi aşmaz: hak 2 iken kazanılan kalkan boşa gider
  (kronolojik hesap: kazanınca `hak = min(2, hak + 1)`, kullanınca `hak = hak - 1`).
  Kullanma şartı (kronolojik hesap): bir önceki (nötr olmayan) gün halkalıysa (tam, bronz veya kalkan) ve elde
  hak varsa (`hak >= 1`), boş geçen gün otomatik olarak kalkanla kapatılır; elde hak olduğu sürece art arda
  boş günler de (ör. `hak = 2` iken iki gün üst üste) otomatik kapanır. Zincir kırılmışken veya henüz hiç
  başlamamışken gelen boş günler kalkan harcamaz.
  **Kalkan otomatik kullanılır**; `core` zincir çıktısı kalkanın kullanıldığı günleri de döndürür ve dün kalkan
  kullanıldıysa arkaplanda küçük bir "kalkan kullanıldı" notu gösterilir.
- **Kilometre taşları:** Başlangıç (0-6), Haftalık Zincir (7-13), Gümüş Zincir (14-29),
  Altın Zincir (30-59), Efsane Zincir (60+). Sıradaki hedef: 60-99 için 100, sonra 365.
- Haftalık hedefler için ayrı hafta zinciri.

### "Yolunda mısın"
- Günlük hedefte beklenen ilerleme, uyanık saatlere (varsayılan 08:00-24:00) doğrusal yayılır.
- Haftalık hedefte kalan günlere göre hesaplanır (ör. çarşamba ve 1/4 antrenman → turuncu).
- Renkler: yeşil (yolunda), turuncu (geride), kırmızı (bu hızla yetişmez). `en_cok` hedeflerde
  limitin %80'i turuncu, aşım kırmızı.

## 7. İlk sürümdeki özellikler

**Arkaplan (Lively)**
- Günlük ve haftalık hedef kartları: ilerleme çubuğu (ör. 7.340 / 10.000), tamamlanınca üstü çizilme animasyonu.
- "Yolunda mısın" rengi.
- Zincir uzunluğu, kalkan sayısı, kilometre taşı unvanı; kalkan otomatik kullanıldığında küçük "kalkan kullanıldı" notu.
- GitHub tarzı yıllık ızgara (her kare bir gün, rengi tamamlanan hedef oranı).
- Spor kartında sıradaki antrenman (Hevy'deki veya manuel işaretlenen son rutinden).
- Instagram kartının köşesinde küçük açılış sayısı.
- Gün içinde tamamlanınca küçük bir kutlama efekti.

**Panel**
- Hedef ekle/düzenle/sil/sırala, tam ve bronz eşikleri.
- Manuel tik (verisi olmayan hedefler ve Hevy'siz antrenman için).
- Geçmiş ve zincir görünümü.
- Cihaz anahtarı oluşturma ve iptal.

**Sosyal medya hedefleri**
- Uygulama bazlı ve "sosyal medya toplamı" kategori hedefi.
- Gece kuralı: 23:00 sonrası sosyal medya 0 dk tam, 10 dk bronz.
- Limite yaklaşınca uyarı: telefonda bildirim (Android yardımcı), arkaplanda turuncu kart.

## 8. Aşamalar

- **M0 — Kurulum:** repo, monorepo yapısı (npm workspaces), `checkpaper` şeması + RLS + pgTAP testleri, Auth
  (e-posta + şifre girişi), GitHub Actions (test + RLS testi + GitHub Pages deploy), `.env.example`, README iskeleti,
  `core`'un Edge Function'da çalıştığını doğrulayan `ping` fonksiyonu (M3'te kaldırıldı).
- **M1 öncesi yapılacak:** panel diğer GitHub Pages siteleriyle aynı origin'i paylaşmamak için Cloudflare Pages'e (`*.pages.dev`, `base: '/'`) taşınır. Supabase Auth'ta Site URL ve Redirect URL'leri (Heatmap yönlendirmeleri korunarak) buna göre güncellenir.
- **M1 — Panel + arkaplan (manuel veriyle):** hedef CRUD, manuel tik, cihaz anahtarı RPC'si, arkaplan sayfası
  Lively'de çalışıyor, tam ekranda durduğu doğrulandı. `packages/core` içinde hedef değerlendirme ve
  **zincir/kalkan/kilometre taşı hesabı** + testler. Wallpaper zip'ini GitHub Releases'e koyan iş.
- **M2 — Heatmap senkronu:** Heatmap'e isteğe bağlı bulut modülü; ders, satranç ve PC sosyal medya oturumları.
  Aralık birleşimi + testler.
- **M3 — Hevy ve Chess.com:** (Hevy Pro alınırsa) Edge Functions + pg_cron ile 15 dakikada bir çekme.
- **M4 — Görsellik (tamamlandı):** yıllık ızgara, "yolunda mısın", animasyonlar, kutlama efekti, sıradaki antrenman gösterimi.
- **M5 — Android yardımcı**, iki alt faz:
  - **M5a (yapıldı):** `cihaz` Edge Function + `android_oturum_yaz` / `android_metrik_yaz` RPC'leri, `android/`
    Kotlin iskeleti, cihaz anahtarı eşleştirme, UsageStats oturumları, açılış sayısı (`core/acilis.ts`), WorkManager
    arka plan eşitleme, `android.yml` CI (test + lint + APK).
  - **M5b (yapıldı):** Health Connect aggregate ile adım/uyku (`android_metrik_yaz`), "Sağlık verisi gönder" ayarı,
    %80 / aşım limit bildirimi (`arkaplan` ucundan hedef çekme, `okuma` kapsamı), gece kuralı uçtan uca testi
    (`core/android-gece.test.ts`). Backend değişikliği gerekmedi.
- **M6 — Cila (yapıldı):** haftalık özet kartı (panel, Instagram story boyutu, PNG indir/paylaş) ve Android ana ekran widget'ı.
  Backend değişikliği gerekmedi (migration ve Edge Function yok).

## 9. Fikir listesi (şimdilik yapılmayacak)

- Heatmap'e Rize tarzı günlük "odak puanı".
- "Hayat ELO'su": hedef tamamlama performansına göre yükselen/düşen puan.
- "Kazanılan süre" modu: ders süresiyle sosyal medya hakkı kazanma (açılıp kapatılabilir mod olarak).
- Heatmap'teki seriyi de zincir tanımına (tam + bronz + kalkan) uydurmak.

## 10. Çalışma kuralları

- Arayüz dili Türkçe (ileride İngilizce seçeneği eklenebilir).
- Hesaplama mantığı `packages/core` içinde saf fonksiyonlar olarak yazılır ve Vitest ile test edilir.
  Özellikle aralık birleşimi, hedef değerlendirme, kalkan ve zincir kurallarının testleri zorunlu.
- Tüm hesaplar `Europe/Istanbul` saat dilimine göre. "Gün" kavramı her yerde tek bir yardımcı fonksiyondan
  geçer (`gunAnahtari(zaman, gunBaslangici)`); tarih hesabı başka yerde elle yapılmaz. Ekranda gösterilen gün için
  `aktifGun` kullanılır (gece taşmasını hesaba katar).
- Gün sınırı (`gun_baslangici`, varsayılan `04:00`) ayarlardan okunur. Sadece oturum tabanlı metriklere
  (ders, satranç, sosyal medya) uygulanır; adım ve uyku Health Connect'in takvim gününe göre alınır.
  Gece kuralı (23:00 sonrası sosyal medya) 23:00 ile gün sınırı arasını kapsar.
- Küçük ve odaklı commit'ler. Commit mesajları ASCII, noreply e-postayla.
- Kod değişikliği varsa testler ve linter çalıştırılır; sadece belge değiştiyse gerekmez.
- Gizli bilgi, token veya kişisel veri asla commit'lenmez. Şüphe varsa sor.
- Minimum veri: buluta sadece hedef hesabı için gereken alanlar gider (kategori, izin listesindeki site alan adı,
  uygulama adı, zaman). Pencere başlıkları, tam URL'ler ve sayfa içerikleri gitmez.
- **Paylaşılan Supabase projesi kuralı:** `supabase migration repair`, `supabase db reset`, `supabase db pull` ve
  `supabase config push` asla çalıştırılmaz (`config.jsonc` yalnızca yerel geliştirme içindir). `db push` varsayılan olarak yerel veritabanını hedeflediğinden uzak proje için `--remote` zorunludur; `db push --remote`'tan önce her zaman `db push --remote --dry-run` çalıştırılır; çıktıda Heatmap'e ait uzak
  migration'lar ya da beklenmeyen bir şey görülürse durulur ve kullanıcıya sorulur.
  Exposed schemas'a `checkpaper` ancak şema oluşturulduktan sonra eklenir.
- Belirsiz bir tasarım kararında tahmin yürütme, sor.

## 11. Açık sorular

- Heatmap oturum senkronu (M2): `bulut.py`'ye ayrı onay ayarı + alan adı izin listesiyle eklenecek; ayrıntılar M2'de.

### Kapanan kararlar
- Supabase: Heatmap'in projesi paylaşılır, `checkpaper` şeması.
- Hevy: manuel tikle başlanır; spor kartındaki rutin döngüsü (Push/Pull/Bacak) M3'e bırakıldı, M1'de serbest `manual_marks.not` alanı kullanılır.
- Panel barındırma ve origin izolasyonu: GitHub Pages yerine **Cloudflare Pages** (`*.pages.dev`, `base: '/'`).
- Sürümleme ve hedef yaşam döngüsü: eşik değişikliği bugünden (`gecerli_baslangic = bugün`) geçerlidir, aynı gün ikinci değişiklik aynı satırı günceller, geçmiş tarihli sürüm açılmaz. Haftalık hedef kapanmış haftada pazar günkü, devam eden haftada bugünkü sürümle değerlendirilir. `goals.aktif` yerine `goals.bitis_tarihi` kullanılır; `metrik`, `periyot`, `yon` kilitlidir.
- Veri olmayan gün: hem `en_az` hem `en_cok` hedeflerde veri yoksa sonuç `yok` sayılır.
- Zincir ve kalkan ayrıntıları: nötr günler kronolojik hesapta atlanır (7'lik tam halka bloğunu ve önceki halkalı gün bağını bozmaz). Elde kalkan hakkı oldukça ardışık boş günler otomatik kapanır; zincir kırıldığında elde kalan kalkan hakkı sıfırlanmaz. Devam eden gün ("bugün") halkalıysa uzunluğa geçici eklenir, halkasızsa zinciri kırmaz ve kalkan harcamaz (`en_cok` hedefler gün kapanana dek `kesin: false`). Haftalık zincir M1'de kalkansız ve unvansız yalnızca uzunluktur; hafta ortasında oluşturulan haftalık hedefin ilk kısmi haftası tutarsa sayılır, tutmazsa `notr` olur. 365 sonrası kilometre taşları 365'in katlarıdır (`730`, `1095`…).
- M3 çekici (Chess.com / Hevy): `supabase/functions/cekici`, pg_cron işi `checkpaper_cekici_15dk` + pg_net ile 15 dakikada bir
  POST edilir. `x-checkpaper-cron` başlığı `CEKICI_CRON_SECRET` ile doğrulanır; URL ve gizli değer migration'a yazılmaz,
  Vault'ta (`checkpaper_cekici_url`, `checkpaper_cekici_gizli`) durur. Yazma tek yoldan, `checkpaper.metrik_esitle`
  (yalnızca `service_role`; kaynak ve metrik beyaz listeli, pencerede gelmeyen satırı siler) ile yapılır. Hata veya
  eksik okumada silme yapılmaz. Pencere varsayılan 3 mantıksal gün (en çok 35, `{"geriGun": n}` ile geriye doldurma).
- Chess.com: `ayarlar.chess_com_kullanici`; oyun, bitiş anına göre 04:00 mantıksal gününe yazılır; Chess.com aylık arşivleri
  UTC aya göre bölündüğünden pencere başlangıcının 1 gün öncesinden başlanarak ay başında önceki ay da okunur.
  `satranc_dk` öncelik listesinde `chess_com` yoktur.
- Hevy: varsayılan kapalı. `HEVY_API_KEY` ve `HEVY_USER_ID` secret'ları ikisi de varsa açılır ve yalnızca
  `user_id = HEVY_USER_ID` olan ve `hevy_etkin` açık hesap için çağrılır (paylaşılan projede başka hesap açsa bile veri çekemez).
  `antrenman_sayisi` günlük antrenman sayısıdır; başlıktan (`Push` / `Pull` / `Bacak`, `Leg`, `İtiş`, `Çekiş`) tür sayaçları yazılır.
- Sıradaki antrenman: `core` `siradakiAntrenman` Push → Pull → Bacak → Push döngüsünü son bilinen türden türetir (Hevy tür
  metrikleri ve `antrenman_sayisi` hedefinin manuel işaret notu; o gün manuel işaret Hevy'yi geçersiz kılar; son 42 gün).
  `durumOzeti().siradakiAntrenman` olarak gelir; arkaplan ve panel antrenman kartında M4'te gösterildi.
- M5a Android gönderimi: tek uç `supabase/functions/cihaz` (`verify_jwt = false`, `x-checkpaper-anahtar`, POST, en çok 200 oturum +
  100 metrik satırı, 64 KiB). Doğrulama + yazma tek SQL fonksiyonunda (`checkpaper.android_oturum_yaz` / `android_metrik_yaz`, yalnızca
  `service_role`); anahtar geçersiz/iptal/kapsamsızsa `null` (401). Başarıda `devices.son_gorulme` güncellenir. Android anahtarı
  kapsamları: `okuma` (M5b hedef okuma), `oturum_yazma`, `metrik_yazma`. Oturum kimliği `sha256("paket|başlangıç ms")` (upsert),
  izin listesinde olmayan uygulama adı `null` yazılır. Adım/uyku (`health_connect`, yalnızca `adim` ve `uyku_dk`) aynı gün için
  `greatest(eski, yeni)` ile yazılır; "Sağlık verisi gönder" ayarı her cihazda varsayılan kapalı (telefonda elle açılır).
- Android oturum kuralları: ön plan olaylarından oturum; aynı uygulamanın ≤5 sn aralıklı oturumları birleşir (etkinlik geçişi
  "yeni açılış" sayılmaz), <1 sn atılır, tek oturum en çok 6 saat. YouTube `diger` kategorisiyle gider (yalnızca `youtube_dk`,
  sosyal toplamı şişirmez); Instagram, X, TikTok `sosyal`. Açılış sayısı = o uygulamanın Android paket adıyla gelen oturum sayısı
  (başlangıcının mantıksal günü); yalnızca Android oturumu olan kullanıcıda gösterilir. İlk eşitleme son 36 saati, sonrakiler son
  başarılı eşitlemeden 2 saat öncesini tarar (en çok 3 gün); o an bir oturumun ortasına düşerse tarama o oturumun başından
  başlar (`Depo.sonrakiTaramaMs`), böylece uzun oturum tek kimlikle uzar ve sahte açılış oluşmaz. Android `minSdk 28`, `targetSdk 35`; arka plan WorkManager 15 dk +
  `BOOT_COMPLETED` + uygulama açılışı + elle eşitleme (kalıcı bildirimli servis yok). Anahtar Android Keystore (AES-GCM) ile saklanır.
- M5b Health Connect: `androidx.health.connect:connect-client` aggregate (`aggregateGroupByPeriod`, günlük dilimler; kayıtlar tek tek
  toplanmaz). Adım/uyku takvim gününe göre (cihazın yerel takvim günü, gün sınırı uygulanmaz); bugün + önceki 2 gün gönderilir,
  sunucu `greatest` ile yazar. "Sağlık verisi gönder" varsayılan kapalı, yalnızca telefonda elle açılır. İzinler: `READ_STEPS`,
  `READ_SLEEP`, isteğe bağlı `READ_HEALTH_DATA_IN_BACKGROUND`. Arka planda (WorkManager) yalnızca arka plan izni varsa okunur,
  yoksa uygulama açıkken eşitlenir. Health Connect kurulu değil / izin yok / `SecurityException` durumları ana ekranda kısa
  not olur ve UsageStats eşitlemesini asla bozmaz (sağlık ve bildirim adımları ayrı, kendi hatalarını yakalar).
  Rationale: `IzinGerekceActivity` (`ACTION_SHOW_PERMISSIONS_RATIONALE` ve Android 14+ `VIEW_PERMISSION_USAGE`).
- M5b limit bildirimi: Android anahtarının `okuma` kapsamıyla `arkaplan` ucundan ham veri çekilir (GET, 15 dk'lık eşitlemeyle
  birlikte; günlük `en_cok` oturum hedefi yoksa saatte en çok bir kez). Bugünkü değer Kotlin'de `core` hesabının küçük bir
  karşılığıyla (`HedefUyarilari.kt`: gün/gece penceresi, aralık birleşimi, manuel işaret, sürüm seçimi, tempo) bulunur; sapmayı
  `android/app/src/test/resources/uyari_vakalari.json` fixture'ı yakalar (Kotlin testi + `apps/wallpaper/src/veri/android-uyari.test.ts`).
  Eşikler `tempo.ts` ile aynıdır: değer >= limitin %80'i ve değer > limit. Gün + hedef + eşik başına en çok 1 bildirim (yerelde
  saklanır, ertesi gün temizlenir); %80'i atlayıp aşıma çıkan hedef için tek (aşım) bildirim gelir; bildirim gösterilemezse
  (izin kapalı) eşik gönderilmiş sayılmaz. Bildirim kanalı `limit_uyarilari`, Android 13+ `POST_NOTIFICATIONS`. Haftalık ve
  `daily_metrics` tabanlı hedefler için uyarı yok.
- Android yayını: `android-v<versionName>` etiketi `android-release.yml`'i çalıştırır (test + lint + imzalı release APK + SHA-256 → GitHub
  Release, `--latest=false`). Etiket `versionName` ile uyuşmazsa ya da keystore secret'ı eksikse hata verir. Şu anki sürüm 0.5.0 (`versionCode = 6`).
- Android CI/imza: yerelde SDK gerekmez; `android.yml` birim test + lint + debug APK artifact üretir, release'i yalnızca derler. Keystore secret'ları
  (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) tanımlı değilse standart debug
  imzasına düşer. Gradle wrapper repoda yok (sürüm workflow'da sabit).
- Lively sunucu adresi: self-host uyumu için `LivelyProperties.json`'da `sunucuAdresi` alanı bulunur (boşsa build'deki `VITE_SUPABASE_URL` kullanılır).
- Panel mimarisi ve saat pencereleri: sunucu durumu için TanStack Query + bağımlılıksız hash router; saat ayarları mantıksal güne göre yorumlanır (`24:00` kabul edilir, `gece_baslangici >= 12:00`, `uyanik_baslangic <> uyanik_bitis`).
- Başlangıç hedefleri (veritabanına pasif yazılmaz, panelde seçilebilir şablon olarak sunulur):
  - 10.000 adım (bronz 5.000)
  - Haftada 4 antrenman (bronz 3)
  - 3,5 saat ders (bronz 30 dk)
  - 30 dk satranç (bronz 10 dk)
  - Sosyal medya toplamı en çok 60 dk (bronz 90 dk)
  - 23:00 sonrası sosyal medya 0 dk (bronz 10 dk)
- Tempo ("yolunda mısın", `core/tempo.ts`): `en_az` hedefte beklenen ilerleme uyanık saatlere (haftalıkta 7 güne) doğrusal yayılır; beklenenin %10'u kadar pay yeşil sayılır, kalan sürede gereken hız planlanan hızın 2 katını aşarsa kırmızı ("yetişmez"), değilse turuncu. `en_cok` hedefte limitin %80'i turuncu, aşım kırmızı. Eşikler `tempo.ts` başındaki sabitlerdedir; haftalık hedefte hafta her zaman 7 gün sayılır (ortada açılan hedefin kısmi haftası ayrıca ayarlanmaz).
- M6 haftalık özet kartı: hesap `packages/core/src/haftalikOzet.ts` (`haftalikOzetHesapla`): `durumOzeti` ile aynı halka/zincir/kalkan
  kurallarını yeniden kullanır, yeni kural eklemez. Hafta pazartesi-pazar; zincir ve unvan haftanın son değerlendirilen gününe
  (`min(pazar, bugün)`) kadar hesaplanır; gelecek günler `halka: null`; sürmekte olan bugün sayaçlara (tam/bronz/kalkan/boş) girmez.
  Panelde `Haftalık özet` sekmesi (`#/ozet`), önceki/sonraki hafta gezintisi. Kart 1080×1920 canvas'a `bilesenler/ozetKarti.ts` ile
  kütüphanesiz çizilir (metin/oran mantığı test edilebilir `ozetMetni.ts`'te); PNG indirme `canvas.toBlob`, paylaşma `navigator.share`
  (dosya desteği yoksa PNG öneren not). Görsel hiçbir yere yüklenmez.
- M6 Android widget'ı: `AppWidgetProvider` + `RemoteViews` (ek kütüphane yok), `updatePeriodMillis = 0`. Veri `arkaplan` ucundan
  (`okuma` kapsamı) çekilir; hesap `OzetHesabi.kt` (core'un günlük kısmının Kotlin karşılığı: gün değeri çözümü, eşik, günlük halka,
  zincir/kalkan, unvan, kart biçimi). Haftalık hedefler widget'ta yoktur. Sapma koruması: `ozet_vakalari.json` fixture'ı (tek `veri`,
  dört "şimdi"; beklenenler `durumOzeti` çıktısından üretilir), Kotlin testi + `apps/wallpaper/src/veri/android-ozet.test.ts`.
  Yenileme: 15 dk'lık `EsitlemeYonetici` akışının 4. adımı (yalnızca widget yerleştirilmişse ağa çıkar; kendi hatasını yakalar) ve
  widget'taki ⟳ düğmesi / ilk yerleştirme (tek seferlik WorkManager işi). Başarısızlıkta son iyi özet korunur, widget'ta kısa not görünür.
  Özet yalnızca cihazda önbelleklenir (`Depo.widgetOzeti`); eşleştirme kaldırılınca silinir.
- M6 gerçek cihaz düzeltmeleri: Health Connect izin penceresi açılmaz ya da hiç görünmeden boş dönerse (<1,5 sn) doğrudan
  `ACTION_HEALTH_CONNECT_SETTINGS` açılır (yedek: `android.health.connect.action.HEALTH_HOME_SETTINGS`, sonra uygulama bilgisi);
  kullanıcı pencereyi görüp reddederse zorlanmaz, not + her zaman hazır **Health Connect ayarlarını aç** düğmesi vardır. Adım/uyku
  ve arka plan okuma izinleri ayrı düğmelerle istenir. Pil kısıtlaması zorunlu uyarı değil, isteğe bağlı "anlık güncelleme" seçeneğidir.
  Android sürümü 0.3.0 (`versionCode = 3`).
- M6.1 cila (Android 0.3.1, `versionCode = 4`; backend değişikliği yok): widget'ta güncelleme saati altta değil başlıkta, ⟳'nin solunda
  (`Son: HH:mm`; hata/yenileme durumu da orada kısa halde); en çok 5 hedef satırı, fazlası için 4 satır + `+N hedef daha`. Ana ekran
  `ScrollView`'a sistem çubuğu + çentik boşlukları verilir (içeriğe değil; `clipToPadding`), eşleşmiş cihazda eşleştirme formu gizli,
  yalnızca `Anahtarı değiştir` ile açılır. Haftalık özet kartı: `ozetYerlesim.ts` (hedef sayısına göre dikey yerleşim; `ALT_BOLGE_Y = 1770`
  altı filigrana ayrılmıştır, 7 satıra kadar sığar, fazlası `+N hedef`); sürmekte olan bugün (`HaftalikOzetGunu.devam`) kırmızı değil
  nötr koyu zemin + çerçeveyle çizilir; önizleme genişliği `min(100%, 26rem, 78vh·9/16)`.
- Yedek (panel, Ayarlar): `db/yedek.ts` saf dönüştürme (`YEDEK_SURUMU = 1`, alanlar beyaz listeli; `user_id`, `devices` satırları ve
  anahtar bilgisi girmez), `yedekVerisiniGetir` bütün satırları 1000'lik sayfalarla okur ve sunucunun bildirdiği toplam sayıya
  ulaşamazsa hata verir. Geri yükleme yoktur. Dosya biçimi değişirse sürüm artırılır.
- M7 arkaplan + telefon yenilemesi (Android 0.4.0, `versionCode = 5`):
  - Arkaplan: sahne düzeni (solda selam + büyük saat + "Şimdi" satırı, sağda cam kutular: iç içe hedef halkalı zincir kutusu,
    hedef kutuları, tamamlananlar hapları, hafta halkaları + yıllık ızgara). "Şimdi" metni `apps/wallpaper/src/gorunum.ts`
    (`odakSec`, test: `gorunum.test.ts`). Dört tema (`gece`, `gunbatimi`, `kuzey`, `okyanus`, `apps/wallpaper/src/tema.ts`)
    Lively `tema` açılır listesinden seçilir; arka plan yalnızca statik gradyan (filtre/blur yok).
  - Telefon: ana ekran pano (`MainActivity` + `PanoGorunumleri.kt`), ayarlar `AyarlarActivity`'de. Aynı dört tema
    `Tema.kt`'de (`Depo.tema`), widget de kullanır. Tempo ve "Şimdi" satırı Kotlin'de `Tempo.kt` (core `tempo.ts` +
    `gorunum.ts` karşılığı, `TempoTest.kt`). Özet önbelleği (`Depo.widgetOzeti`) widget yerleştirilmemiş olsa da her eşitlemede
    yenilenir (pano ve akıllı bildirimler okur). `WidgetOzeti` tam eşiği, uyanık penceresini ve işaretlenebilir hedefleri taşır.
  - Widget: tema arka planı ve iç içe halkalar Bitmap olarak çizilir (RemoteViews); küçük (<180dp) ve büyük (4×2) yerleşim.
  - Akıllı bildirimler (`AkilliBildirimler.kt`, kanal `akilli_bildirimler`, varsayılan açık): 19:30-22:30 en geride `en_az`
    hedef hatırlatması, 22:30 sonrası gün sonu özeti; tür başına mantıksal günde en çok bir kez, yalnızca önbellekteki özetten
    (3 saatten eskiyse gönderilmez). `en_cok` uyarıları yalnızca `LimitUyarilari`'nda.
  - Telefondan manuel tik: `cihaz` ucunda isteğe bağlı `isaretler` (en çok 20; `deger: null` = sil) →
    `checkpaper.android_isaret_yaz` (yalnızca `service_role`). Mevcut anahtarlar yeniden eşleştirme gerektirmesin diye ayrı
    kapsam açılmadı, `metrik_yazma` kapsamı kullanılır. Yalnızca anahtar sahibinin bitmemiş hedefleri, tarih bugün-7..bugün+1.
    Antrenmanda Push/Pull/Bacak not olarak yazılır (sıradaki antrenman döngüsü nottan okur).
  - Arkaplandan tıkla-tik: `arkaplan` ucu `POST {isaretler}` kabul eder (aynı `android_isaret_yaz`, aynı kurallar). Yeni kapsam
    `isaret_yazma` yalnızca manuel işaret yazar; yeni Lively anahtarları `okuma` + `isaret_yazma` ile üretilir, eski salt okunur
    anahtarlara sessizce yetki eklenmez (403 `kapsam_yok`, panelden yeni anahtar). Lively'de **Duvar kağıdı girişi: Fare** açık olmalı.
- Görsellik ilkeleri: arkaplanda yalnızca `transform`/`opacity` ile tek seferlik CSS geçişleri kullanılır (sonsuz animasyon, canvas, `backdrop-filter` yok), `prefers-reduced-motion` desteklenir. Kutlama yalnızca aynı mantıksal günde tamamlanma geçişinde tetiklenir; açılışta ve gün dönümünde çıkmaz (`core/kutlama.ts`). Yıllık ızgara `zincir.gunDurumlari`ndan üretilir (`core/izgara.ts`, 53 hafta).
