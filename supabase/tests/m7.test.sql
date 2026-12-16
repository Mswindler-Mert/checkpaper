-- ============================================================================
--  M7 testleri (pgTAP): android cihaz anahtariyla manuel isaret (manual_marks) yazma/silme.
--  Calistirma: `npx supabase test db`
-- ============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

insert into auth.users (id, email) values
  ('a7a7a7a7-0000-4000-8000-000000000001', 'm7_a@test.local'),
  ('b7b7b7b7-0000-4000-8000-000000000002', 'm7_b@test.local');

insert into checkpaper.ayarlar (user_id) values
  ('a7a7a7a7-0000-4000-8000-000000000001'),
  ('b7b7b7b7-0000-4000-8000-000000000002');

insert into checkpaper.devices (id, user_id, ad, tur, kapsam, anahtar_onek, anahtar_hash, iptal_edildi) values
  ('a7000000-0000-4000-8000-00000000000a', 'a7a7a7a7-0000-4000-8000-000000000001', 'A telefon', 'android',
   '{okuma,oturum_yazma,metrik_yazma}', 'ck_a7a7a7a1',
   sha256(convert_to('ck_a7a7a7a1_' || repeat('a1', 32), 'UTF8')), null),
  ('a7000000-0000-4000-8000-00000000000b', 'a7a7a7a7-0000-4000-8000-000000000001', 'A yalniz oturum', 'android',
   '{oturum_yazma}', 'ck_a7a7a7a2',
   sha256(convert_to('ck_a7a7a7a2_' || repeat('a2', 32), 'UTF8')), null),
  ('a7000000-0000-4000-8000-00000000000c', 'a7a7a7a7-0000-4000-8000-000000000001', 'A lively', 'lively',
   '{okuma}', 'ck_a7a7a7a3',
   sha256(convert_to('ck_a7a7a7a3_' || repeat('a3', 32), 'UTF8')), null),
  ('a7000000-0000-4000-8000-00000000000d', 'a7a7a7a7-0000-4000-8000-000000000001', 'A iptal', 'android',
   '{okuma,oturum_yazma,metrik_yazma}', 'ck_a7a7a7a4',
   sha256(convert_to('ck_a7a7a7a4_' || repeat('a4', 32), 'UTF8')), now());

insert into checkpaper.goals (id, user_id, baslik, metrik, periyot, yon) values
  ('a7a00000-0000-4000-8000-000000000001', 'a7a7a7a7-0000-4000-8000-000000000001', 'Antrenman',
   'antrenman_sayisi', 'haftalik', 'en_az'),
  ('b7b00000-0000-4000-8000-000000000001', 'b7b7b7b7-0000-4000-8000-000000000002', 'B hedef',
   'satranc_dk', 'gunluk', 'en_az');

insert into checkpaper.goals (id, user_id, baslik, metrik, periyot, yon, bitis_tarihi) values
  ('a7a00000-0000-4000-8000-000000000002', 'a7a7a7a7-0000-4000-8000-000000000001', 'Bitmis',
   'manuel', 'gunluk', 'en_az', (now() at time zone 'Europe/Istanbul')::date - 3);

create temp table m7_bugun as select (now() at time zone 'Europe/Istanbul')::date as gun;
grant all on m7_bugun to service_role;

-- ----------------------------------------------------------------------------
--  1. Izinler
-- ----------------------------------------------------------------------------
select has_function('checkpaper', 'android_isaret_yaz', array['text', 'jsonb'], 'android_isaret_yaz var');
select ok(
  not has_function_privilege('anon', 'checkpaper.android_isaret_yaz(text, jsonb)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'checkpaper.android_isaret_yaz(text, jsonb)', 'EXECUTE')
  and has_function_privilege('service_role', 'checkpaper.android_isaret_yaz(text, jsonb)', 'EXECUTE'),
  'android_isaret_yaz: yalnizca service_role calistirabilir'
);

set local role service_role;

-- ----------------------------------------------------------------------------
--  2. Anahtar dogrulama: gecersiz / kapsamsiz / lively / iptal -> null
-- ----------------------------------------------------------------------------
select is(checkpaper.android_isaret_yaz('bozuk', '[]'), null, 'bicimsiz anahtar null');
select is(checkpaper.android_isaret_yaz('ck_a7a7a7a2_' || repeat('a2', 32), '[]'), null,
  'metrik_yazma kapsami olmayan anahtar null');
select is(checkpaper.android_isaret_yaz('ck_a7a7a7a3_' || repeat('a3', 32), '[]'), null, 'lively anahtari null');
select is(checkpaper.android_isaret_yaz('ck_a7a7a7a4_' || repeat('a4', 32), '[]'), null, 'iptal anahtar null');

-- ----------------------------------------------------------------------------
--  3. Yazma, guncelleme, silme
-- ----------------------------------------------------------------------------
select is(
  checkpaper.android_isaret_yaz('ck_a7a7a7a1_' || repeat('a1', 32), jsonb_build_array(
    jsonb_build_object('goal_id', 'a7a00000-0000-4000-8000-000000000001', 'tarih', (select gun from m7_bugun),
                       'deger', 1, 'not', 'Push'))),
  1, 'isaret yazildi');
select is(
  (select "not" from checkpaper.manual_marks where goal_id = 'a7a00000-0000-4000-8000-000000000001'),
  'Push', 'not yazildi ve user_id cihaz sahibinden geldi');
select is(
  checkpaper.android_isaret_yaz('ck_a7a7a7a1_' || repeat('a1', 32), jsonb_build_array(
    jsonb_build_object('goal_id', 'a7a00000-0000-4000-8000-000000000001', 'tarih', (select gun from m7_bugun),
                       'deger', 2, 'not', 'Pull'))),
  1, 'ayni gun ikinci isaret guncellenir');
select is(
  (select deger from checkpaper.manual_marks where goal_id = 'a7a00000-0000-4000-8000-000000000001'),
  2::numeric, 'deger guncellendi');
select is(
  checkpaper.android_isaret_yaz('ck_a7a7a7a1_' || repeat('a1', 32), jsonb_build_array(
    jsonb_build_object('goal_id', 'a7a00000-0000-4000-8000-000000000001', 'tarih', (select gun from m7_bugun),
                       'deger', null))),
  1, 'deger null isareti siler');

-- ----------------------------------------------------------------------------
--  4. Reddedilenler
-- ----------------------------------------------------------------------------
select throws_ok(
  format($$select checkpaper.android_isaret_yaz('ck_a7a7a7a1_' || repeat('a1', 32),
    '[{"goal_id":"b7b00000-0000-4000-8000-000000000001","tarih":"%s","deger":1}]')$$,
    (select gun from m7_bugun)),
  '23503', null, 'baska kullanicinin hedefine yazilamaz');
select throws_ok(
  format($$select checkpaper.android_isaret_yaz('ck_a7a7a7a1_' || repeat('a1', 32),
    '[{"goal_id":"a7a00000-0000-4000-8000-000000000002","tarih":"%s","deger":1}]')$$,
    (select gun from m7_bugun)),
  '23503', null, 'bitmis hedefe bitisten sonraki gune yazilamaz');
select throws_ok(
  format($$select checkpaper.android_isaret_yaz('ck_a7a7a7a1_' || repeat('a1', 32),
    '[{"goal_id":"a7a00000-0000-4000-8000-000000000001","tarih":"%s","deger":1}]')$$,
    (select gun - 8 from m7_bugun)),
  '23514', null, '7 gunden eski tarih reddedilir');

select * from finish();
rollback;
