-- ============================================================================
--  RLS ve izin testleri (pgTAP). Çalıştırma: `npx supabase test db` (Docker gerekir; CI'da koşar).
--  Her şey tek işlemde yapılır ve sonunda geri alınır.
-- ============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(40);

-- ----------------------------------------------------------------------------
--  Hazırlık (postgres rolüyle, RLS dışında): A ve B kullanıcıları, her tabloda birer satır
-- ----------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'a@test.local'),
  ('22222222-2222-4222-8222-222222222222', 'b@test.local');

insert into checkpaper.ayarlar (user_id) values
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222');

insert into checkpaper.goals (id, user_id, baslik, metrik, periyot, yon) values
  ('aaaaaaaa-0000-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111111', 'A adım', 'adim', 'gunluk', 'en_az'),
  ('bbbbbbbb-0000-4000-8000-00000000000b', '22222222-2222-4222-8222-222222222222', 'B adım', 'adim', 'gunluk', 'en_az');

insert into checkpaper.goal_versions (user_id, goal_id, gecerli_baslangic, tam_esik, bronz_esik) values
  ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-0000-4000-8000-00000000000a', '2026-12-01', 10000, 5000),
  ('22222222-2222-4222-8222-222222222222', 'bbbbbbbb-0000-4000-8000-00000000000b', '2026-12-01', 10000, 5000);

insert into checkpaper.devices (id, user_id, ad, tur, kapsam, anahtar_onek, anahtar_hash) values
  ('aaaaaaaa-1111-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111111', 'A telefon', 'android',
   '{oturum_yazma}', 'ck_aaaaaaaa', sha256('a'::bytea)),
  ('bbbbbbbb-1111-4000-8000-00000000000b', '22222222-2222-4222-8222-222222222222', 'B telefon', 'android',
   '{oturum_yazma}', 'ck_bbbbbbbb', sha256('b'::bytea));

insert into checkpaper.sessions (user_id, cihaz_id, kaynak_oturum_id, kategori, uygulama, baslangic, bitis) values
  ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-1111-4000-8000-00000000000a', 'a1a1a1a1-0000-4000-8000-000000000001', 'sosyal',
   'com.instagram.android', '2026-12-12 10:00+00', '2026-12-12 10:10+00'),
  ('22222222-2222-4222-8222-222222222222', 'bbbbbbbb-1111-4000-8000-00000000000b', 'b1b1b1b1-0000-4000-8000-000000000001', 'sosyal',
   'com.instagram.android', '2026-12-12 10:00+00', '2026-12-12 10:10+00');

insert into checkpaper.daily_metrics (user_id, tarih, metrik, kaynak, deger) values
  ('11111111-1111-4111-8111-111111111111', '2026-12-12', 'adim', 'health_connect', 7340),
  ('22222222-2222-4222-8222-222222222222', '2026-12-12', 'adim', 'health_connect', 9000);

insert into checkpaper.manual_marks (user_id, goal_id, tarih, deger) values
  ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-0000-4000-8000-00000000000a', '2026-12-12', 1),
  ('22222222-2222-4222-8222-222222222222', 'bbbbbbbb-0000-4000-8000-00000000000b', '2026-12-12', 1);

-- ----------------------------------------------------------------------------
--  A olarak oturum aç
-- ----------------------------------------------------------------------------
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}';

-- A her tabloda yalnızca kendi satırını görür
select is((select count(*) from checkpaper.ayarlar), 1::bigint, 'ayarlar: A yalnızca kendi satırını görür');
select is((select count(*) from checkpaper.goals), 1::bigint, 'goals: A yalnızca kendi satırını görür');
select is((select count(*) from checkpaper.goal_versions), 1::bigint, 'goal_versions: A yalnızca kendi satırını görür');
select is((select count(id) from checkpaper.devices), 1::bigint, 'devices: A yalnızca kendi satırını görür');
select is((select count(*) from checkpaper.sessions), 1::bigint, 'sessions: A yalnızca kendi satırını görür');
select is((select count(*) from checkpaper.daily_metrics), 1::bigint, 'daily_metrics: A yalnızca kendi satırını görür');
select is((select count(*) from checkpaper.manual_marks), 1::bigint, 'manual_marks: A yalnızca kendi satırını görür');

-- Başkası adına yazma ve başkasının satırına bağlanma engellenir
select throws_ok(
  $$insert into checkpaper.goals (user_id, baslik, metrik, periyot, yon)
    values ('22222222-2222-4222-8222-222222222222', 'sahte', 'adim', 'gunluk', 'en_az')$$,
  '42501', null, 'goals: A, B adına hedef ekleyemez');
select throws_ok(
  $$insert into checkpaper.goal_versions (goal_id, gecerli_baslangic, tam_esik)
    values ('bbbbbbbb-0000-4000-8000-00000000000b', '2026-12-12', 1)$$,
  '23503', null, 'goal_versions: A, B''nin hedefine sürüm ekleyemez');
select throws_ok(
  $$insert into checkpaper.manual_marks (goal_id, tarih, deger)
    values ('bbbbbbbb-0000-4000-8000-00000000000b', '2026-12-11', 1)$$,
  '23503', null, 'manual_marks: A, B''nin hedefine tik ekleyemez');
select throws_ok(
  $$insert into checkpaper.sessions (cihaz_id, kaynak_oturum_id, kategori, baslangic, bitis)
    values ('bbbbbbbb-1111-4000-8000-00000000000b', 'c1c1c1c1-0000-4000-8000-000000000001', 'sosyal',
            now() - interval '5 minutes', now())$$,
  '23503', null, 'sessions: A, B''nin cihazına oturum yazamaz');
select throws_ok(
  $$update checkpaper.goals set user_id = '22222222-2222-4222-8222-222222222222'
    where id = 'aaaaaaaa-0000-4000-8000-00000000000a'$$,
  '42501', null, 'goals: A, kendi hedefini B''ye aktaramaz');
select throws_ok(
  $$insert into checkpaper.devices (ad, tur) values ('sahte', 'lively')$$,
  '42501', null, 'devices: istemci doğrudan cihaz ekleyemez');
select throws_ok(
  $$select anahtar_hash from checkpaper.devices$$,
  '42501', null, 'devices: anahtar_hash okunamaz');
select throws_ok(
  $$update checkpaper.devices set anahtar_hash = sha256('x'::bytea)
    where id = 'aaaaaaaa-1111-4000-8000-00000000000a'$$,
  '42501', null, 'devices: anahtar_hash değiştirilemez');

-- A kendi verisini yönetebilir
select lives_ok(
  $$insert into checkpaper.goals (baslik, metrik, periyot, yon) values ('Ders', 'ders_dk', 'gunluk', 'en_az')$$,
  'goals: A kendi hedefini ekler (user_id varsayılanı auth.uid())');
select lives_ok(
  $$insert into checkpaper.sessions (cihaz_id, kaynak_oturum_id, kategori, baslangic, bitis)
    values ('aaaaaaaa-1111-4000-8000-00000000000a', 'a2a2a2a2-0000-4000-8000-000000000002', 'ders',
            now() - interval '5 minutes', now())$$,
  'sessions: A kendi cihazına oturum ekler (identity sütunu ek izin istemez)');

select throws_ok(
  $$update checkpaper.ayarlar set saat_dilimi = 'Mars/Olympus'
    where user_id = '11111111-1111-4111-8111-111111111111'$$,
  '23514', null, 'ayarlar: desteklenmeyen saat dilimi reddedilir');

-- Oturumlar yalnızca izinli uygulama adı ve UUID/hash biçiminde kimlik taşır
select lives_ok(
  $$insert into checkpaper.sessions (cihaz_id, kaynak_oturum_id, kategori, uygulama, baslangic, bitis)
    values ('aaaaaaaa-1111-4000-8000-00000000000a', repeat('ab', 32), 'sosyal', 'youtube.com',
            now() - interval '5 minutes', now())$$,
  'sessions: izinli uygulama ve hex hash kimlik kabul edilir');
select throws_ok(
  $$insert into checkpaper.sessions (cihaz_id, kaynak_oturum_id, kategori, uygulama, baslangic, bitis)
    values ('aaaaaaaa-1111-4000-8000-00000000000a', 'a3a3a3a3-0000-4000-8000-000000000003', 'diger', 'example.com',
            now() - interval '5 minutes', now())$$,
  '23503', null, 'sessions: izin listesinde olmayan uygulama adı reddedilir');
select throws_ok(
  $$insert into checkpaper.sessions (cihaz_id, kaynak_oturum_id, kategori, baslangic, bitis)
    values ('aaaaaaaa-1111-4000-8000-00000000000a', 'Serbest Metin', 'diger', now() - interval '5 minutes', now())$$,
  '23514', null, 'sessions: UUID/hash biçiminde olmayan oturum kimliği reddedilir');
select throws_ok(
  $$select * from checkpaper.izinli_uygulamalar$$,
  '42501', null, 'izinli_uygulamalar: istemci okuyamaz');
select throws_ok(
  $$insert into checkpaper.izinli_uygulamalar (uygulama) values ('example.com')$$,
  '42501', null, 'izinli_uygulamalar: istemci ekleyemez');
select lives_ok(
  $$select id, ad, tur, kapsam, anahtar_onek, son_gorulme, iptal_edildi from checkpaper.devices$$,
  'devices: izinli sütunlar okunur');
select lives_ok(
  $$update checkpaper.devices set iptal_edildi = now() + interval '1 year'
    where id = 'aaaaaaaa-1111-4000-8000-00000000000a'$$,
  'devices: A kendi cihazını iptal edebilir');

-- İptal tek yönlüdür
select is((select iptal_edildi from checkpaper.devices where id = 'aaaaaaaa-1111-4000-8000-00000000000a'),
  now(), 'devices: iptal zamanı istemcinin verdiği değil sunucu saatidir');
select throws_ok(
  $$update checkpaper.devices set iptal_edildi = null where id = 'aaaaaaaa-1111-4000-8000-00000000000a'$$,
  '23514', null, 'devices: iptal edilmiş anahtar geri açılamaz');
select throws_ok(
  $$update checkpaper.devices set iptal_edildi = now() - interval '1 day'
    where id = 'aaaaaaaa-1111-4000-8000-00000000000a'$$,
  '23514', null, 'devices: iptal zamanı sonradan değiştirilemez');
select lives_ok(
  $$update checkpaper.devices set ad = 'A eski telefon' where id = 'aaaaaaaa-1111-4000-8000-00000000000a'$$,
  'devices: iptal edilmiş cihazın adı değiştirilebilir');

-- Hata vermeden etkisiz kalması gereken saldırılar (sonuçları aşağıda postgres olarak doğrulanır)
update checkpaper.goals set baslik = 'ele geçirildi' where id = 'bbbbbbbb-0000-4000-8000-00000000000b';
delete from checkpaper.sessions where cihaz_id = 'bbbbbbbb-1111-4000-8000-00000000000b';
delete from checkpaper.daily_metrics where user_id = '22222222-2222-4222-8222-222222222222';
update checkpaper.ayarlar set gun_baslangici = '00:00' where user_id = '22222222-2222-4222-8222-222222222222';

-- ----------------------------------------------------------------------------
--  B'nin verisi değişmedi
-- ----------------------------------------------------------------------------
reset role;

select is((select baslik from checkpaper.goals where id = 'bbbbbbbb-0000-4000-8000-00000000000b'),
  'B adım', 'goals: A, B''nin hedefini güncelleyemedi');
select is((select count(*) from checkpaper.sessions where user_id = '22222222-2222-4222-8222-222222222222'),
  1::bigint, 'sessions: A, B''nin oturumunu silemedi');
select is((select count(*) from checkpaper.daily_metrics where user_id = '22222222-2222-4222-8222-222222222222'),
  1::bigint, 'daily_metrics: A, B''nin metriğini silemedi');
select is((select gun_baslangici from checkpaper.ayarlar where user_id = '22222222-2222-4222-8222-222222222222'),
  '04:00'::time, 'ayarlar: A, B''nin ayarını değiştiremedi');

-- ----------------------------------------------------------------------------
--  anon şemaya hiç erişemez
-- ----------------------------------------------------------------------------
set local role anon;
set local "request.jwt.claims" to '{"role":"anon"}';

select throws_ok($$select * from checkpaper.goals$$, '42501', null, 'anon: goals okunamaz');
select throws_ok($$select id from checkpaper.devices$$, '42501', null, 'anon: devices okunamaz');

reset role;

-- ----------------------------------------------------------------------------
--  Fonksiyon izinleri: public ve anon hiçbirini, authenticated yalnızca izin listesini çalıştırır
-- ----------------------------------------------------------------------------
select is_empty(
  $$select p.oid::regprocedure::text
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'checkpaper'
       and (has_function_privilege('public', p.oid, 'EXECUTE')
            or has_function_privilege('anon', p.oid, 'EXECUTE'))$$,
  'fonksiyonlar: public ve anon hiçbir checkpaper fonksiyonunu çalıştıramaz');

select is(
  (select coalesce(array_agg(p.proname order by p.proname), '{}'::name[])
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'checkpaper'
      and has_function_privilege('authenticated', p.oid, 'EXECUTE')),
  array['cihaz_olustur', 'hedef_olustur']::name[],
  'fonksiyonlar: authenticated yalnızca izin listesindeki RPC''leri çalıştırabilir');

-- Varsayılan yetkiler: sonradan eklenen fonksiyon da kapalı doğar (işlem sonunda geri alınır)
create function checkpaper.test_yeni_fonksiyon() returns integer language sql as 'select 1';

select ok(not has_function_privilege('authenticated', 'checkpaper.test_yeni_fonksiyon()', 'EXECUTE'),
  'fonksiyonlar: yeni fonksiyonu authenticated çalıştıramaz');
select ok(not has_function_privilege('anon', 'checkpaper.test_yeni_fonksiyon()', 'EXECUTE'),
  'fonksiyonlar: yeni fonksiyonu anon çalıştıramaz');
select ok(has_function_privilege('service_role', 'checkpaper.test_yeni_fonksiyon()', 'EXECUTE'),
  'fonksiyonlar: yeni fonksiyonu service_role çalıştırabilir');

select * from finish();
rollback;
