-- ============================================================================
--  Dersler ve ders konuları: RLS, kısıt ve okuma verisi testleri (pgTAP).
--  Çalıştırma: `npx supabase test db`
-- ============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(26);

insert into auth.users (id, email) values
  ('dededede-0000-4000-8000-000000000001', 'ders_a@test.local'),
  ('dededede-0000-4000-8000-000000000002', 'ders_b@test.local');
insert into checkpaper.ayarlar (user_id) values ('dededede-0000-4000-8000-000000000001');
insert into checkpaper.devices (id, user_id, ad, tur, kapsam, anahtar_onek, anahtar_hash) values
  ('de000000-0000-4000-8000-00000000000a', 'dededede-0000-4000-8000-000000000001', 'Ders lively', 'lively',
   '{okuma}', 'ck_dededed1', sha256(convert_to('ck_dededed1_' || repeat('d1', 32), 'UTF8')));
insert into checkpaper.dersler (id, user_id, kod, ad, guncellendi) values
  ('aaaaaaaa-0000-4000-8000-0000000000d1', 'dededede-0000-4000-8000-000000000001', 'numeric', 'Numeric', now() - interval '1 day'),
  ('bbbbbbbb-0000-4000-8000-0000000000d1', 'dededede-0000-4000-8000-000000000002', 'numeric', 'B dersi', now() - interval '1 day');
insert into checkpaper.ders_konulari (id, user_id, ders_id, kod, ad) values
  ('bbbbbbbb-0000-4000-8000-0000000000e1', 'dededede-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-0000000000d1', 'k01', 'B konusu');

select is(
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'checkpaper' and c.relname in ('dersler', 'ders_konulari') and c.relrowsecurity),
  2::bigint, 'iki tabloda da RLS açık');
select is(
  (select ders_kapasite_dk from checkpaper.ayarlar where user_id = 'dededede-0000-4000-8000-000000000001'),
  360, 'günlük kapasite varsayılanı 6 saat');

-- A olarak
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"dededede-0000-4000-8000-000000000001","role":"authenticated"}';

select is((select count(*) from checkpaper.dersler), 1::bigint, 'A yalnızca kendi dersini görür');
select is((select count(*) from checkpaper.ders_konulari), 0::bigint, 'A, B''nin konusunu görmez');
select throws_ok(
  $$insert into checkpaper.dersler (user_id, kod, ad) values ('dededede-0000-4000-8000-000000000002', 'x', 'sahte')$$,
  '42501', null, 'A, B adına ders ekleyemez');
select throws_ok(
  $$insert into checkpaper.ders_konulari (user_id, ders_id, kod, ad)
    values ('dededede-0000-4000-8000-000000000002', 'bbbbbbbb-0000-4000-8000-0000000000d1', 'x', 'sahte')$$,
  '42501', null, 'A, B adına konu ekleyemez');
select throws_ok(
  $$insert into checkpaper.ders_konulari (ders_id, kod, ad)
    values ('bbbbbbbb-0000-4000-8000-0000000000d1', 'k09', 'sızma')$$,
  '23503', null, 'A kendi konusunu B''nin dersine bağlayamaz');
select lives_ok(
  $$insert into checkpaper.ders_konulari (ders_id, kod, ad, sira, tahmini_dk, durum) values
    ('aaaaaaaa-0000-4000-8000-0000000000d1', 'k02', 'Simpson', 2, 60, 'baslamadi'),
    ('aaaaaaaa-0000-4000-8000-0000000000d1', 'k01', 'Bisection', 1, 45, 'bitti')$$,
  'A kendi dersine konu ekler');
select lives_ok(
  $$insert into checkpaper.ders_konulari (ders_id, kod, ad, sira, tahmini_dk, durum)
    values ('aaaaaaaa-0000-4000-8000-0000000000d1', 'k02', 'Simpson', 2, 60, 'anlatildi')
    on conflict (ders_id, kod) do update set durum = excluded.durum$$,
  'aynı rapor ikinci kez gelince konu güncellenir');
select is((select count(*) from checkpaper.ders_konulari), 2::bigint, 'ikinci rapor kayıt çoğaltmaz');

select throws_ok(
  $$insert into checkpaper.dersler (kod, ad) values ('numeric', 'Tekrar')$$,
  '23505', null, 'aynı ders kodu iki kez açılamaz');
select throws_ok(
  $$insert into checkpaper.dersler (kod, ad) values ('Büyük Kod', 'X')$$,
  '23514', null, 'geçersiz ders kodu reddedilir');
select throws_ok(
  $$insert into checkpaper.dersler (kod, ad) values ('bos', '  ')$$,
  '23514', null, 'boş ders adı reddedilir');
select throws_ok(
  $$insert into checkpaper.dersler (kod, ad, tur) values ('tur', 'X', 'odev')$$,
  '23514', null, 'geçersiz tür reddedilir');
select throws_ok(
  $$insert into checkpaper.ders_konulari (ders_id, kod, ad, durum)
    values ('aaaaaaaa-0000-4000-8000-0000000000d1', 'k03', 'X', 'belki')$$,
  '23514', null, 'geçersiz durum reddedilir');
select throws_ok(
  $$insert into checkpaper.ders_konulari (ders_id, kod, ad, tahmini_dk)
    values ('aaaaaaaa-0000-4000-8000-0000000000d1', 'k03', 'X', 0)$$,
  '23514', null, '0 dakika reddedilir');
select throws_ok(
  $$update checkpaper.ayarlar set ders_kapasite_dk = 10$$,
  '23514', null, 'çok küçük kapasite reddedilir');
select lives_ok(
  $$update checkpaper.ayarlar set ders_kapasite_dk = 420$$, 'A kapasitesini değiştirir');

update checkpaper.dersler set ad = 'ele geçirildi' where id = 'bbbbbbbb-0000-4000-8000-0000000000d1';
delete from checkpaper.ders_konulari where id = 'bbbbbbbb-0000-4000-8000-0000000000e1';
reset role;
select is((select ad from checkpaper.dersler where id = 'bbbbbbbb-0000-4000-8000-0000000000d1'),
  'B dersi', 'A, B''nin dersini değiştiremedi');
select is((select count(*) from checkpaper.ders_konulari where id = 'bbbbbbbb-0000-4000-8000-0000000000e1'),
  1::bigint, 'A, B''nin konusunu silemedi');

-- Okuma verisi
set local role service_role;
select is(
  jsonb_path_query_array(checkpaper.cihaz_okuma_verisi('ck_dededed1_' || repeat('d1', 32)), '$.dersler[*].konular[*].kod'),
  '["k01", "k02"]'::jsonb, 'okuma verisi yalnızca kendi konularını sırayla gönderir');
select is(
  checkpaper.cihaz_okuma_verisi('ck_dededed1_' || repeat('d1', 32)) -> 'ders_kapasite_dk',
  '420'::jsonb, 'okuma verisi kapasiteyi gönderir');
select is(
  checkpaper.cihaz_okuma_verisi('ck_dededed1_' || repeat('d1', 32)) -> 'gorevler',
  '[]'::jsonb, 'okuma verisi görev listesini göndermeye devam eder');
reset role;

delete from checkpaper.dersler where id = 'aaaaaaaa-0000-4000-8000-0000000000d1';
select is((select count(*) from checkpaper.ders_konulari where ders_id = 'aaaaaaaa-0000-4000-8000-0000000000d1'),
  0::bigint, 'ders silinince konuları da silinir');

set local role anon;
set local "request.jwt.claims" to '{"role":"anon"}';
select throws_ok($$select * from checkpaper.dersler$$, '42501', null, 'anon: dersler okunamaz');
select throws_ok($$select * from checkpaper.ders_konulari$$, '42501', null, 'anon: konular okunamaz');
reset role;

select * from finish();
rollback;
