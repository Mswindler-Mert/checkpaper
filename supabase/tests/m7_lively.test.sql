-- ============================================================================
--  M7 Lively testleri (pgTAP): 'isaret_yazma' kapsamli Lively anahtariyla manuel isaret.
--  Calistirma: `npx supabase test db`
-- ============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(8);

insert into auth.users (id, email) values
  ('c7c7c7c7-0000-4000-8000-000000000001', 'm7l_c@test.local');

insert into checkpaper.ayarlar (user_id) values ('c7c7c7c7-0000-4000-8000-000000000001');

insert into checkpaper.devices (id, user_id, ad, tur, kapsam, anahtar_onek, anahtar_hash, iptal_edildi) values
  ('c7000000-0000-4000-8000-00000000000a', 'c7c7c7c7-0000-4000-8000-000000000001', 'C lively yeni', 'lively',
   '{okuma,isaret_yazma}', 'ck_c7c7c7c1',
   sha256(convert_to('ck_c7c7c7c1_' || repeat('c1', 32), 'UTF8')), null),
  ('c7000000-0000-4000-8000-00000000000b', 'c7c7c7c7-0000-4000-8000-000000000001', 'C lively eski', 'lively',
   '{okuma}', 'ck_c7c7c7c2',
   sha256(convert_to('ck_c7c7c7c2_' || repeat('c2', 32), 'UTF8')), null),
  ('c7000000-0000-4000-8000-00000000000c', 'c7c7c7c7-0000-4000-8000-000000000001', 'C android yalniz isaret',
   'android', '{isaret_yazma}', 'ck_c7c7c7c3',
   sha256(convert_to('ck_c7c7c7c3_' || repeat('c3', 32), 'UTF8')), null);

insert into checkpaper.goals (id, user_id, baslik, metrik, periyot, yon) values
  ('c7c00000-0000-4000-8000-000000000001', 'c7c7c7c7-0000-4000-8000-000000000001', 'Satranc',
   'satranc_dk', 'gunluk', 'en_az');

create temp table m7l_bugun as select (now() at time zone 'Europe/Istanbul')::date as gun;
grant all on m7l_bugun to service_role;

-- 1. Kapsam kisiti yeni degeri kabul eder, bilinmeyeni reddeder
select throws_ok(
  $$update checkpaper.devices set kapsam = '{okuma,her_sey}' where id = 'c7000000-0000-4000-8000-00000000000b'$$,
  '23514', null, 'bilinmeyen kapsam reddedilir');

-- 2. cihaz_olustur: yeni Lively anahtari isaret_yazma tasir
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"c7c7c7c7-0000-4000-8000-000000000001","role":"authenticated"}';
create temp table m7l_yeni as select * from checkpaper.cihaz_olustur('Yeni arkaplan', 'lively');
reset role;
select is(
  (select kapsam from checkpaper.devices where id = (select cihaz_id from m7l_yeni)),
  '{okuma,isaret_yazma}'::text[], 'yeni Lively anahtari okuma + isaret_yazma');

set local role service_role;

-- 3. Lively + isaret_yazma yazar; eski Lively ve yanlis turdeki kapsam null
select is(
  checkpaper.android_isaret_yaz('ck_c7c7c7c1_' || repeat('c1', 32), jsonb_build_array(
    jsonb_build_object('goal_id', 'c7c00000-0000-4000-8000-000000000001', 'tarih', (select gun from m7l_bugun),
                       'deger', 30))),
  1, 'Lively anahtari isaret yazar');
select is(
  (select deger from checkpaper.manual_marks where goal_id = 'c7c00000-0000-4000-8000-000000000001'),
  30::numeric, 'isaret degeri yazildi');
select is(checkpaper.android_isaret_yaz('ck_c7c7c7c2_' || repeat('c2', 32), '[]'), null,
  'isaret_yazma kapsami olmayan eski Lively anahtari null');
select is(checkpaper.android_isaret_yaz('ck_c7c7c7c3_' || repeat('c3', 32), '[]'), null,
  'android anahtari icin isaret_yazma yetmez (metrik_yazma gerekir)');
select is(
  checkpaper.android_isaret_yaz('ck_c7c7c7c1_' || repeat('c1', 32), jsonb_build_array(
    jsonb_build_object('goal_id', 'c7c00000-0000-4000-8000-000000000001', 'tarih', (select gun from m7l_bugun),
                       'deger', null))),
  1, 'Lively anahtari isareti siler');

-- 4. Lively anahtari okuma da yapabilir (mevcut okuma ucu bozulmadi)
select isnt(checkpaper.cihaz_okuma_verisi('ck_c7c7c7c1_' || repeat('c1', 32)), null,
  'isaret_yazma kapsamli Lively anahtari okuyabilir');

select * from finish();
rollback;
