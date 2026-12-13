-- ============================================================================
--  M2 sema, oturum kisitlari, upsert ve okuma penceresi testleri (pgTAP).
--  Calistirma: `npx supabase test db`
-- ============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(20);

-- ----------------------------------------------------------------------------
--  1. Izinli uygulamalar listesi packages/core IZINLI_UYGULAMALAR ile birebir eslesir (K2, A7)
-- ----------------------------------------------------------------------------
select is(
  (select array_agg(uygulama order by uygulama) from checkpaper.izinli_uygulamalar),
  array[
    'chess-coach',
    'chess.com',
    'com.google.android.youtube',
    'com.instagram.android',
    'com.twitter.android',
    'com.zhiliaoapp.musically',
    'instagram.com',
    'lichess.org',
    'reddit.com',
    'tiktok.com',
    'twitch.tv',
    'x.com',
    'youtube.com'
  ]::text[],
  'izinli_uygulamalar: packages/core listesiyle birebir aynidir'
);

-- ----------------------------------------------------------------------------
--  Hazirlik: M2 test kullanicilari A ve B
-- ----------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('55555555-5555-4555-8555-555555555555', 'm2_a@test.local'),
  ('66666666-6666-4666-8666-666666666666', 'm2_b@test.local');

insert into checkpaper.ayarlar (user_id) values
  ('55555555-5555-4555-8555-555555555555'),
  ('66666666-6666-4666-8666-666666666666');

-- B kullanicisi icin gizli cihaz ve oturum (sizinti testleri icin)
insert into checkpaper.devices (id, user_id, ad, tur, kapsam) values
  ('bbbbbbbb-6666-4000-8000-00000000000b', '66666666-6666-4666-8666-666666666666', 'B Heatmap', 'heatmap', '{}');

insert into checkpaper.sessions (user_id, cihaz_id, kaynak_oturum_id, kategori, uygulama, baslangic, bitis) values
  ('66666666-6666-4666-8666-666666666666', 'bbbbbbbb-6666-4000-8000-00000000000b',
   repeat('b6', 32), 'satranc', 'lichess.org', now() - interval '20 minutes', now() - interval '5 minutes');

-- ----------------------------------------------------------------------------
--  A kullanicisi olarak oturum ac ve cihazlari olustur
-- ----------------------------------------------------------------------------
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"55555555-5555-4555-8555-555555555555","role":"authenticated"}';

-- 2) A icin 60 gun oncesinden baslayan bir hedef + heatmap ve lively cihazlari
select lives_ok(
  $$select checkpaper.hedef_olustur(
      'Satranc', 'satranc_dk', 'gunluk', 'en_az', 30, 10, '{1,2,3,4,5,6,7}',
      (current_date - 60)
    ),
    set_config('test.m2_heatmap_id', h.cihaz_id::text, true),
    set_config('test.m2_lively_id', l.cihaz_id::text, true),
    set_config('test.m2_lively_anahtar', l.anahtar, true)
    from checkpaper.cihaz_olustur('Masaustu Heatmap', 'heatmap') as h,
         checkpaper.cihaz_olustur('Masaustu Lively', 'lively') as l$$,
  'hazirlik: A hedef, heatmap ve lively cihazlarini olusturur'
);

-- 3) Baslangicta heatmap cihazinin son_gorulme alani bostur
select is(
  (select son_gorulme from checkpaper.devices where id = current_setting('test.m2_heatmap_id')::uuid),
  null::timestamptz,
  'devices: oturum yazilmadan once heatmap son_gorulme bostur'
);

-- 4) Yeni izinli uygulamalar (chess-coach, reddit.com, twitch.tv) ve diger (uygulama = null) toplu yazilir
select lives_ok(
  $$insert into checkpaper.sessions (cihaz_id, kaynak_oturum_id, kategori, uygulama, baslangic, bitis) values
    (current_setting('test.m2_heatmap_id')::uuid, repeat('a1', 32), 'satranc', 'chess-coach',
     now() - interval '50 minutes', now() - interval '20 minutes'),
    (current_setting('test.m2_heatmap_id')::uuid, repeat('a2', 32), 'sosyal', 'reddit.com',
     now() - interval '18 minutes', now() - interval '10 minutes'),
    (current_setting('test.m2_heatmap_id')::uuid, repeat('a3', 32), 'diger', null,
     now() - interval '9 minutes', now() - interval '2 minutes'),
    -- Pencere baslangicini (current_date - 61 00:00Z) asan sinir oturumu (baslangic disarida, bitis iceride)
    (current_setting('test.m2_heatmap_id')::uuid, repeat('a4', 32), 'sosyal', 'twitch.tv',
     ((current_date - 61)::timestamp at time zone 'UTC') - interval '30 minutes',
     ((current_date - 61)::timestamp at time zone 'UTC') + interval '30 minutes'),
    -- Pencere baslangicindan tamamen once biten cok eski oturum (okuma sorgusunda elenmeli)
    (current_setting('test.m2_heatmap_id')::uuid, repeat('a5', 32), 'ders', null,
     ((current_date - 62)::timestamp at time zone 'UTC'),
     ((current_date - 61)::timestamp at time zone 'UTC'))$$,
  'sessions: yeni izinli uygulamalar ve toplu oturum ekleme basarilidir'
);

-- 5) Toplu yazim sonunda devices.son_gorulme ifade duzeyinde guncellenir (K3)
select is(
  (select son_gorulme from checkpaper.devices where id = current_setting('test.m2_heatmap_id')::uuid),
  now(),
  'devices: sessions yazimi heatmap cihazinin son_gorulme alanini gunceller'
);

-- guncellendi testini netlestirmek icin a1 satirinin guncellendi degerini 10 dk geriye cek
reset role;
update checkpaper.sessions
   set guncellendi = now() - interval '10 minutes'
 where cihaz_id = current_setting('test.m2_heatmap_id')::uuid
   and kaynak_oturum_id = repeat('a1', 32);

-- Dogrudan postgres guncellemesinde tetikleyici degisiklik gormedigi icin postgres ile dogrudan ayarla:
-- (Yukaridaki UPDATE veri sutunlarini degistirmedigi icin ayni kaldi; veri sutununu ayni tutarak test icin tablo tetikleyicisini gecici degil baslangic degeriyle kurgulayalim)
delete from checkpaper.sessions
 where cihaz_id = current_setting('test.m2_heatmap_id')::uuid
   and kaynak_oturum_id = repeat('a1', 32);

insert into checkpaper.sessions (user_id, cihaz_id, kaynak_oturum_id, kategori, uygulama, baslangic, bitis, guncellendi)
values (
  '55555555-5555-4555-8555-555555555555',
  current_setting('test.m2_heatmap_id')::uuid,
  repeat('a1', 32),
  'satranc',
  'chess-coach',
  now() - interval '50 minutes',
  now() - interval '20 minutes',
  now() - interval '10 minutes'
);

set local role authenticated;
set local "request.jwt.claims" to '{"sub":"55555555-5555-4555-8555-555555555555","role":"authenticated"}';

-- 6) Birebir ayni veriyle ON CONFLICT upsert hatasiz calisir (idempotent)
select lives_ok(
  $$insert into checkpaper.sessions (cihaz_id, kaynak_oturum_id, kategori, uygulama, baslangic, bitis)
    values (current_setting('test.m2_heatmap_id')::uuid, repeat('a1', 32), 'satranc', 'chess-coach',
            now() - interval '50 minutes', now() - interval '20 minutes')
    on conflict (cihaz_id, kaynak_oturum_id) do update
       set kategori = excluded.kategori,
           uygulama = excluded.uygulama,
           baslangic = excluded.baslangic,
           bitis = excluded.bitis$$,
  'sessions: ayni (cihaz_id, kaynak_oturum_id) ile tekrar upsert idempotent calisir'
);

-- 7) Degismeyen satirda guncellendi ilerlemez ve satir sayisi cogalmaz
select is(
  (select guncellendi from checkpaper.sessions
    where cihaz_id = current_setting('test.m2_heatmap_id')::uuid
      and kaynak_oturum_id = repeat('a1', 32)),
  now() - interval '10 minutes',
  'sessions: veri degismediginde upsert guncellendi zaman damgasini degistirmez'
);

-- 8) Devam eden oturumun bitis zamani uzadiginda upsert ayni satiri gunceller
select lives_ok(
  $$insert into checkpaper.sessions (cihaz_id, kaynak_oturum_id, kategori, uygulama, baslangic, bitis)
    values (current_setting('test.m2_heatmap_id')::uuid, repeat('a1', 32), 'satranc', 'chess-coach',
            now() - interval '50 minutes', now() - interval '15 minutes')
    on conflict (cihaz_id, kaynak_oturum_id) do update
       set kategori = excluded.kategori,
           uygulama = excluded.uygulama,
           baslangic = excluded.baslangic,
           bitis = excluded.bitis$$,
  'sessions: uzayan oturumda upsert bitis zamanini gunceller'
);

-- 9) Veri degistiginde guncellendi now() olur
select is(
  (select guncellendi from checkpaper.sessions
    where cihaz_id = current_setting('test.m2_heatmap_id')::uuid
      and kaynak_oturum_id = repeat('a1', 32)),
  now(),
  'sessions: bitis degistiginde guncellendi sunucu saatine ilerler'
);

-- 10-14) Sure, gelecek zaman ve cihaz kapsami kisitlari (K3)
select throws_ok(
  $$insert into checkpaper.sessions (cihaz_id, kaynak_oturum_id, kategori, baslangic, bitis)
    values (current_setting('test.m2_heatmap_id')::uuid, repeat('c0', 32), 'ders',
            now() - interval '5 minutes', now() - interval '5 minutes')$$,
  '23514', null, 'sessions: sifir uzunluklu (bitis = baslangic) oturum reddedilir'
);

select throws_ok(
  $$insert into checkpaper.sessions (cihaz_id, kaynak_oturum_id, kategori, baslangic, bitis)
    values (current_setting('test.m2_heatmap_id')::uuid, repeat('c1', 32), 'ders',
            now() - interval '5 minutes', now() - interval '10 minutes')$$,
  '23514', null, 'sessions: ters (bitis < baslangic) oturum reddedilir'
);

select throws_ok(
  $$insert into checkpaper.sessions (cihaz_id, kaynak_oturum_id, kategori, baslangic, bitis)
    values (current_setting('test.m2_heatmap_id')::uuid, repeat('c2', 32), 'ders',
            now() - interval '25 hours', now()) $$,
  '23514', null, 'sessions: 24 saati asan tekil oturum reddedilir'
);

select throws_ok(
  $$insert into checkpaper.sessions (cihaz_id, kaynak_oturum_id, kategori, baslangic, bitis)
    values (current_setting('test.m2_heatmap_id')::uuid, repeat('c3', 32), 'ders',
            now(), now() + interval '2 hours')$$,
  '23514', null, 'sessions: gelecekteki (now + 15 dk ustu) oturum reddedilir'
);

select throws_ok(
  $$insert into checkpaper.sessions (cihaz_id, kaynak_oturum_id, kategori, baslangic, bitis)
    values (current_setting('test.m2_lively_id')::uuid, repeat('c4', 32), 'ders',
            now() - interval '10 minutes', now() - interval '5 minutes')$$,
  '23514', null, 'sessions: salt okunur lively cihazina oturum yazilamaz'
);

-- 15) B kullanicisi A'nin (cihaz_id, kaynak_oturum_id) anahtarina ON CONFLICT ile dokunamaz (RLS 42501)
set local "request.jwt.claims" to '{"sub":"66666666-6666-4666-8666-666666666666","role":"authenticated"}';

select throws_ok(
  $$insert into checkpaper.sessions (cihaz_id, kaynak_oturum_id, kategori, baslangic, bitis)
    values (current_setting('test.m2_heatmap_id')::uuid, repeat('a1', 32), 'diger',
            now() - interval '10 minutes', now() - interval '5 minutes')
    on conflict (cihaz_id, kaynak_oturum_id) do update set kategori = 'diger'$$,
  '42501', null, 'sessions: B kullanicisi A''nin cihaz oturumunu upsert ile ezemez'
);

-- ----------------------------------------------------------------------------
--  16-17) service_role ile cihaz_okuma_verisi pencere ve izolasyon kontrolu (K6)
-- ----------------------------------------------------------------------------
reset role;
set local role service_role;

-- A'nin 5 oturumundan pencere oncesinde biten a5 elenir, sinir tasan a4 dahil 4 oturum doner
select is(
  (select jsonb_array_length(checkpaper.cihaz_okuma_verisi(current_setting('test.m2_lively_anahtar')) -> 'sessions')),
  4,
  'cihaz_okuma_verisi: bitis > pencere_baslangic ile sinir tasan oturumu icerir, cok eskiyi dislar'
);

select ok(
  (select checkpaper.cihaz_okuma_verisi(current_setting('test.m2_lively_anahtar'))::text not like '%lichess.org%'
      and checkpaper.cihaz_okuma_verisi(current_setting('test.m2_lively_anahtar'))::text not like '%kaynak_oturum_id%'
      and checkpaper.cihaz_okuma_verisi(current_setting('test.m2_lively_anahtar'))::text not like '%cihaz_id%'),
  'cihaz_okuma_verisi: B kullanicisinin oturumunu ve ic kimlik sutunlarini sizdirmaz'
);

-- ----------------------------------------------------------------------------
--  18-20) Iptal edilmis heatmap cihazina ekleme/guncelleme engeli ve fonksiyon izinleri
-- ----------------------------------------------------------------------------
reset role;
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"55555555-5555-4555-8555-555555555555","role":"authenticated"}';

update checkpaper.devices
   set iptal_edildi = now()
 where id = current_setting('test.m2_heatmap_id')::uuid;

select throws_ok(
  $$insert into checkpaper.sessions (cihaz_id, kaynak_oturum_id, kategori, baslangic, bitis)
    values (current_setting('test.m2_heatmap_id')::uuid, repeat('d1', 32), 'ders',
            now() - interval '10 minutes', now() - interval '5 minutes')$$,
  '23514', null, 'sessions: iptal edilmis heatmap cihazina yeni oturum eklenemez'
);

select throws_ok(
  $$update checkpaper.sessions
       set bitis = now() - interval '1 minute'
     where cihaz_id = current_setting('test.m2_heatmap_id')::uuid
       and kaynak_oturum_id = repeat('a1', 32)$$,
  '23514', null, 'sessions: iptal edilmis heatmap cihazindaki mevcut oturum guncellenemez'
);

reset role;

select ok(
  not has_function_privilege('authenticated', 'checkpaper.sessions_dogrula()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'checkpaper.sessions_cihaz_son_gorulme_guncelle()', 'EXECUTE'),
  'fonksiyonlar: M2 tetikleyici fonksiyonlari authenticated rolune dogrudan acik degildir'
);

select * from finish();
rollback;
