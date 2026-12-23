-- ============================================================================
--  Gece tasmasi ayari testleri (pgTAP): varsayilan kapali, RLS ve okuma verisi.
--  Calistirma: `npx supabase test db`
-- ============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

select col_type_is('checkpaper', 'ayarlar', 'gece_tasmasi_baslangic', 'date', 'sutun date tipinde');
select col_is_null('checkpaper', 'ayarlar', 'gece_tasmasi_baslangic', 'sutun bos birakilabilir');

insert into auth.users (id, email) values
  ('d8d8d8d8-0000-4000-8000-000000000001', 'tasma_a@test.local'),
  ('d8d8d8d8-0000-4000-8000-000000000002', 'tasma_b@test.local');
insert into checkpaper.ayarlar (user_id) values
  ('d8d8d8d8-0000-4000-8000-000000000001'),
  ('d8d8d8d8-0000-4000-8000-000000000002');
insert into checkpaper.devices (id, user_id, ad, tur, kapsam, anahtar_onek, anahtar_hash) values
  ('d8000000-0000-4000-8000-00000000000a', 'd8d8d8d8-0000-4000-8000-000000000001', 'Tasma lively', 'lively',
   '{okuma}', 'ck_d8d8d8d1', sha256(convert_to('ck_d8d8d8d1_' || repeat('d1', 32), 'UTF8')));

select is(
  (select gece_tasmasi_baslangic from checkpaper.ayarlar where user_id = 'd8d8d8d8-0000-4000-8000-000000000001'),
  null::date, 'varsayilan kapali (NULL)');

-- Okuma verisi: kapaliyken alan vardir ve null'dur; diger ayarlar degismez
set local role service_role;
select is(
  checkpaper.cihaz_okuma_verisi('ck_d8d8d8d1_' || repeat('d1', 32)) -> 'ayarlar',
  '{"gun_baslangici":"04:00","uyanik_baslangic":"08:00","uyanik_bitis":"24:00","gece_baslangici":"23:00","saat_dilimi":"Europe/Istanbul","gece_tasmasi_baslangic":null}'::jsonb,
  'okuma verisi: eski alanlar ayni, yeni alan null');

-- Kullanici yalnizca kendi ayarini degistirir
reset role;
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"d8d8d8d8-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok(
  $$update checkpaper.ayarlar set gece_tasmasi_baslangic = '2026-12-28'$$,
  'kullanici tarihi yazabilir');
reset role;
select is(
  (select gece_tasmasi_baslangic from checkpaper.ayarlar where user_id = 'd8d8d8d8-0000-4000-8000-000000000001'),
  '2026-12-28'::date, 'kendi satiri guncellendi');
select is(
  (select gece_tasmasi_baslangic from checkpaper.ayarlar where user_id = 'd8d8d8d8-0000-4000-8000-000000000002'),
  null::date, 'baska kullanicinin satiri degismedi (RLS)');

set local role service_role;
select is(
  checkpaper.cihaz_okuma_verisi('ck_d8d8d8d1_' || repeat('d1', 32)) #>> '{ayarlar,gece_tasmasi_baslangic}',
  '2026-12-28', 'okuma verisi tarihi YYYY-AA-GG gonderir');
reset role;

select ok(
  not has_function_privilege('authenticated', 'checkpaper.cihaz_okuma_verisi(text)', 'execute')
    and not has_function_privilege('anon', 'checkpaper.cihaz_okuma_verisi(text)', 'execute')
    and has_function_privilege('service_role', 'checkpaper.cihaz_okuma_verisi(text)', 'execute'),
  'okuma fonksiyonunu yalnizca service_role calistirir');

select * from finish();
rollback;
