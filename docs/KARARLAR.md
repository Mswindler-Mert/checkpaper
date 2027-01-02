# Karar geçmişi

`CLAUDE.md`'den 2026-12-25'te olduğu gibi taşındı. Her oturumda okunmaz; ilgili modül ya da özellik adıyla ara.
Bugün geçerli kurallar `CLAUDE.md`'dedir; çelişkide o geçerlidir. Yeni kararlar en sona eklenir.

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
  Release, `--latest=false`). Etiket `versionName` ile uyuşmazsa ya da keystore secret'ı eksikse hata verir. Şu anki sürüm 0.6.0 (`versionCode = 7`).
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
- Dersler (sınav dönemi; `20270101000000_dersler.sql`): `dersler` ve `ders_konulari` görevlerden ve hedeflerden ayrıdır; zincir,
  halka ve kalkana etkisi yoktur. Migration panel sürümünden önce uygulanır.
  - Hesap `core/ders.ts` (`derslerOzeti`): kalan süre başlamadı %100, anlatıldı %50, bitti (testi geçti) %0. Süresi boş konu dersin
    ortalamasını alır (`~` ile gösterilir). Konu listesi olmayan ders 0 değil "belirsiz"dir ve toplama girmez. Günde gereken, her tarih
    için "o tarihe kadarki toplam / kalan gün"ün en büyüğüdür; günlük kapasite `ayarlar.ders_kapasite_dk` (ders hedefinden ayrı).
  - Rapor `core/dersRaporu.ts`: sohbetin `[DERS]…[/DERS]` metni panele yapıştırılır, fark gösterilip onayla yazılır. Konu önce kodla,
    kod yoksa adla eşleşir; raporda olmayan konu silinmez, durum geriye gitmez, aynı rapor ikinci kez değişiklik üretmez.
  - Arkaplan: `cihaz_okuma_verisi` `dersler` ve `ders_kapasite_dk` alanlarını da verir. Tarihi gelmemiş ders varken `DersPanosu` saat
    bloğunun yerine geçer, son tarih geçince saat bloğu kendiliğinden döner. `YEDEK_SURUMU` değişmedi (yalnız alan eklendi).
