-- ============================================================================
--  Görevler tablosu RLS, kısıt ve tetikleyici testleri (pgTAP).
--  Çalıştırma: `npx supabase test db` (her şey tek işlemde yapılır ve geri alınır).
-- ============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(22);

-- ----------------------------------------------------------------------------
--  Hazırlık (postgres rolüyle, RLS dışında): A ve B kullanıcıları, birer görev
-- ----------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'a@test.local'),
  ('22222222-2222-4222-8222-222222222222', 'b@test.local');

insert into checkpaper.gorevler (id, user_id, baslik, guncellendi) values
  ('aaaaaaaa-0000-4000-8000-00000000000a', '11111111-1111-4111-8111-111111111111',
   'A görevi', now() - interval '1 day'),
  ('bbbbbbbb-0000-4000-8000-00000000000b', '22222222-2222-4222-8222-222222222222',
   'B görevi', now() - interval '1 day');

-- RLS açık
select ok(
  (select c.relrowsecurity
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'checkpaper' and c.relname = 'gorevler'),
  'gorevler: RLS açık');

-- ----------------------------------------------------------------------------
--  A olarak oturum aç
-- ----------------------------------------------------------------------------
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}';

-- A yalnızca kendi satırını görür
select is((select count(*) from checkpaper.gorevler), 1::bigint,
  'gorevler: A yalnızca kendi satırını görür');

-- B adına ekleme ve satırı B'ye aktarma engellenir
select throws_ok(
  $$insert into checkpaper.gorevler (user_id, baslik)
    values ('22222222-2222-4222-8222-222222222222', 'sahte')$$,
  '42501', null, 'gorevler: A, B adına görev ekleyemez');
select throws_ok(
  $$update checkpaper.gorevler set user_id = '22222222-2222-4222-8222-222222222222'
    where id = 'aaaaaaaa-0000-4000-8000-00000000000a'$$,
  '42501', null, 'gorevler: A, kendi görevini B''ye aktaramaz');

-- Varsayılan user_id oturum sahibine yazılır
select lives_ok(
  $$insert into checkpaper.gorevler (id, baslik, is_adi, aciklama, hafta, tahmini_dk, zorluk)
    values ('aaaaaaaa-0000-4000-8000-000000000002', 'Model eğit', 'ML projesi',
            E'1. Veriyi temizle\n2. Modeli eğit', '2026-12-28', 45, 'orta')$$,
  'gorevler: A kendi görevini ekler (user_id varsayılanı auth.uid())');
select is(
  (select user_id from checkpaper.gorevler where id = 'aaaaaaaa-0000-4000-8000-000000000002'),
  '11111111-1111-4111-8111-111111111111'::uuid,
  'gorevler: varsayılan user_id oturum sahibidir');

-- Kısıtlar (23514)
select throws_ok(
  $$insert into checkpaper.gorevler (baslik) values ('   ')$$,
  '23514', null, 'gorevler: boş başlık reddedilir');
select throws_ok(
  $$insert into checkpaper.gorevler (baslik) values (repeat('a', 121))$$,
  '23514', null, 'gorevler: 120 karakterden uzun başlık reddedilir');
select throws_ok(
  $$insert into checkpaper.gorevler (baslik, is_adi) values ('İş', repeat('a', 61))$$,
  '23514', null, 'gorevler: 60 karakterden uzun iş adı reddedilir');
select throws_ok(
  $$insert into checkpaper.gorevler (baslik, aciklama) values ('Not', repeat('a', 4001))$$,
  '23514', null, 'gorevler: 4000 karakterden uzun açıklama reddedilir');
select throws_ok(
  $$insert into checkpaper.gorevler (baslik, gun, hafta)
    values ('Çakışma', '2026-12-28', '2026-12-28')$$,
  '23514', null, 'gorevler: gun ve hafta birlikte dolu olamaz');
select throws_ok(
  $$insert into checkpaper.gorevler (baslik, hafta) values ('Salı hafta', '2026-12-29')$$,
  '23514', null, 'gorevler: pazartesi olmayan hafta reddedilir');
select throws_ok(
  $$insert into checkpaper.gorevler (baslik, zorluk) values ('Zorluk', 'imkansiz')$$,
  '23514', null, 'gorevler: geçersiz zorluk reddedilir');
select throws_ok(
  $$insert into checkpaper.gorevler (baslik, tahmini_dk) values ('Sıfır dk', 0)$$,
  '23514', null, 'gorevler: 0 dakika tahmini süre reddedilir');
select throws_ok(
  $$insert into checkpaper.gorevler (baslik, tahmini_dk) values ('Aşırı dk', 6001)$$,
  '23514', null, 'gorevler: 6000 dakikadan büyük tahmini süre reddedilir');

-- Tetikleyici: tek işlemde now() sabit olduğundan eski guncellendi güncellemeyle now() olur
select ok(
  (select guncellendi < now()
     from checkpaper.gorevler
    where id = 'aaaaaaaa-0000-4000-8000-00000000000a'),
  'gorevler: güncelleme öncesi guncellendi eskidir');
update checkpaper.gorevler set baslik = 'A güncellendi'
  where id = 'aaaaaaaa-0000-4000-8000-00000000000a';
select is(
  (select guncellendi
     from checkpaper.gorevler
    where id = 'aaaaaaaa-0000-4000-8000-00000000000a'),
  now(),
  'gorevler: güncelleme tetikleyicisi guncellendi''yi now() yapar');

-- B'nin satırını güncelleme ve silme etkisiz kalır (aşağıda postgres olarak doğrulanır)
update checkpaper.gorevler set baslik = 'ele geçirildi'
  where id = 'bbbbbbbb-0000-4000-8000-00000000000b';
delete from checkpaper.gorevler
  where id = 'bbbbbbbb-0000-4000-8000-00000000000b';

-- A kendi satırını silebilir
select lives_ok(
  $$delete from checkpaper.gorevler where id = 'aaaaaaaa-0000-4000-8000-000000000002'$$,
  'gorevler: A kendi görevini silebilir');

-- ----------------------------------------------------------------------------
--  B'nin satırı değişmedi
-- ----------------------------------------------------------------------------
reset role;

select is(
  (select baslik from checkpaper.gorevler where id = 'bbbbbbbb-0000-4000-8000-00000000000b'),
  'B görevi',
  'gorevler: A, B''nin görevini güncelleyemedi');
select is(
  (select count(*) from checkpaper.gorevler where id = 'bbbbbbbb-0000-4000-8000-00000000000b'),
  1::bigint,
  'gorevler: A, B''nin görevini silemedi');

-- ----------------------------------------------------------------------------
--  anon erişemez
-- ----------------------------------------------------------------------------
set local role anon;
set local "request.jwt.claims" to '{"role":"anon"}';

select throws_ok($$select * from checkpaper.gorevler$$, '42501', null, 'anon: gorevler okunamaz');
select throws_ok(
  $$insert into checkpaper.gorevler (baslik) values ('anon')$$,
  '42501', null, 'anon: gorevler eklenemez');

reset role;

select * from finish();
rollback;
