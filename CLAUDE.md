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

Tamamlandı; özgün liste `docs/KARARLAR.md`'de.

## 8. Aşamalar

M0–M7 yapıldı (Android 0.5.0). Aşama ayrıntıları ve karar geçmişi `docs/KARARLAR.md`'de. O dosya her oturumda okunmaz;
bir modülü değiştirmeden önce modül, dosya ya da özellik adıyla içinde ara ve yalnız ilgili maddeyi oku.
Orada bu dosyayla çelişen eski bir madde varsa bu dosya geçerlidir.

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
- Yeni kararlar `docs/KARARLAR.md`'nin sonuna yazılır; bu dosyaya yalnız sonraki her işi etkileyen bir kural çıktıysa tek satır eklenir.

## 11. Geçerli teknik kararlar

**Başlangıç hedefleri** (veritabanına pasif yazılmaz, panelde seçilebilir şablon olarak sunulur):
- 10.000 adım (bronz 5.000)
- Haftada 4 antrenman (bronz 3)
- 3,5 saat ders (bronz 30 dk)
- 30 dk satranç (bronz 10 dk)
- Sosyal medya toplamı en çok 60 dk (bronz 90 dk)
- 23:00 sonrası sosyal medya 0 dk (bronz 10 dk)

**Hesap**
- Veri olmayan gün `en_az` ve `en_cok` hedeflerin ikisinde de `yok` sayılır. Nötr günler zincir hesabında atlanır; süren gün
  halkasızsa zinciri kırmaz ve kalkan harcamaz.
- Eşik değişikliği bugünden geçerlidir; geçmiş tarihli sürüm açılmaz.
- **Kotlin'de `core` karşılığı olan hesaplar birlikte değişir:** `HedefUyarilari.kt`, `OzetHesabi.kt`, `Tempo.kt`. Sapmayı
  `uyari_vakalari.json` ve `ozet_vakalari.json` fixture'ları yakalar.

**Sunucu**
- Chess.com/Hevy çekicisi yalnız `checkpaper.metrik_esitle` ile yazar; hata veya eksik okumada silme yapılmaz. Çekicinin URL'si
  ve gizli değeri Vault'ta durur, migration'a yazılmaz.
- Android yalnız `cihaz` ucuna gönderir; yazan SQL fonksiyonları yalnız `service_role`'a açıktır. Adım/uyku `greatest(eski, yeni)` ile yazılır.
- Mevcut cihaz anahtarına sessizce yeni yetki eklenmez. Arkaplandan tik `isaret_yazma` kapsamı ister.
- Hevy yalnız `HEVY_USER_ID` hesabı için çağrılır.

**Android**
- "Sağlık verisi gönder" varsayılan kapalıdır. Sağlık, bildirim ve widget adımları kendi hatasını yakalar; UsageStats eşitlemesini bozmaz.
- Yayın `android-v<versionName>` etiketiyle yapılır; etiket `versionName` ile aynı olmalı. Gradle wrapper repoda yok, derleme CI'da.

**Arkaplan ve panel**
- Arkaplanda yalnız `transform`/`opacity` ile tek seferlik geçişler; sonsuz animasyon, canvas, `backdrop-filter` yok.
  `prefers-reduced-motion` desteklenir.
- Yedek dosyasına `user_id`, `devices` ve anahtar bilgisi girmez; biçim değişirse `YEDEK_SURUMU` artırılır.
