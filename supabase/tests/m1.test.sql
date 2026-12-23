-- ============================================================================
--  M1 sema, kisit ve RPC testleri (pgTAP). Calistirma: `npx supabase test db`
-- ============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(35);

-- ----------------------------------------------------------------------------
--  Hazirlik: M1 test kullanicilari A ve B
-- ----------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('33333333-3333-4333-8333-333333333333', 'm1_a@test.local'),
  ('44444444-4444-4444-8444-444444444444', 'm1_b@test.local');

insert into checkpaper.ayarlar (user_id) values
  ('33333333-3333-4333-8333-333333333333'),
  ('44444444-4444-4444-8444-444444444444');

-- B kullanicisi icin sizinti testinde kullanilacak gizli bir hedef
insert into checkpaper.goals (id, user_id, baslik, metrik, periyot, yon) values
  ('bbbbbbbb-2222-4000-8000-00000000000b', '44444444-4444-4444-8444-444444444444', 'B gizli hedef', 'adim', 'gunluk', 'en_az');

insert into checkpaper.goal_versions (user_id, goal_id, gecerli_baslangic, tam_esik, bronz_esik) values
  ('44444444-4444-4444-8444-444444444444', 'bbbbbbbb-2222-4000-8000-00000000000b', '2026-12-01', 8000, 4000);

-- auth.uid() yokken RPC'ler reddedilir
set local "request.jwt.claims" to '{}';

select throws_ok(
  $$select * from checkpaper.cihaz_olustur('Yetkisiz', 'lively')$$,
  '42501', null, 'cihaz_olustur: auth.uid() yokken hata verir');

select throws_ok(
  $$select checkpaper.hedef_olustur('Yetkisiz', 'adim', 'gunluk', 'en_az', 10000, 5000, '{1,2,3,4,5,6,7}', '2026-12-12')$$,
  '42501', null, 'hedef_olustur: auth.uid() yokken hata verir');

-- ----------------------------------------------------------------------------
--  A kullanicisi olarak oturum ac
-- ----------------------------------------------------------------------------
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}';

-- 1) hedef_olustur atomik ekleme ve tutarlilik kontrolleri
select lives_ok(
  $$select set_config(
      'test.hedef_id',
      checkpaper.hedef_olustur('10.000 adim', 'adim', 'gunluk', 'en_az', 10000, 5000, '{1,2,3,4,5,6,7}', '2026-12-12', 10, true)::text,
      true
    )$$,
  'hedef_olustur: gecerli en_az hedef ve ilk surumunu olusturur');

select is(
  (select count(*) from checkpaper.goals where id = current_setting('test.hedef_id')::uuid),
  1::bigint,
  'hedef_olustur: goals satiri olustu');

select is(
  (select count(*) from checkpaper.goal_versions where goal_id = current_setting('test.hedef_id')::uuid),
  1::bigint,
  'hedef_olustur: goal_versions satiri olustu');

select throws_ok(
  $$select checkpaper.hedef_olustur('Ters en_az', 'adim', 'gunluk', 'en_az', 5000, 10000, '{1,2,3,4,5,6,7}', '2026-12-12')$$,
  '23514', null, 'hedef_olustur: en_az hedefte bronz > tam reddedilir');

select throws_ok(
  $$select checkpaper.hedef_olustur('Ters en_cok', 'sosyal_dk', 'gunluk', 'en_cok', 60, 30, '{1,2,3,4,5,6,7}', '2026-12-12')$$,
  '23514', null, 'hedef_olustur: en_cok hedefte bronz < tam reddedilir');

select throws_ok(
  $$insert into checkpaper.goal_versions (goal_id, gecerli_baslangic, tam_esik, bronz_esik, aktif_gunler)
    values (current_setting('test.hedef_id')::uuid, '2026-12-13', 10000, 5000, '{1,1}')$$,
  '23514', null, 'goal_versions: tekrar eden aktif_gunler reddedilir');

select throws_ok(
  $$update checkpaper.goal_versions set bronz_esik = 20000
     where goal_id = current_setting('test.hedef_id')::uuid$$,
  '23514', null, 'goal_versions: guncellemede bronz > tam reddedilir');

-- 2) ayarlar saat kisitlari (K15)
select throws_ok(
  $$update checkpaper.ayarlar set uyanik_baslangic = '08:00', uyanik_bitis = '08:00'
     where user_id = '33333333-3333-4333-8333-333333333333'$$,
  '23514', null, 'ayarlar: esit uyanik baslangic ve bitis reddedilir');

select throws_ok(
  $$update checkpaper.ayarlar set gece_baslangici = '11:59'
     where user_id = '33333333-3333-4333-8333-333333333333'$$,
  '23514', null, 'ayarlar: 12:00 oncesi gece_baslangici reddedilir');

-- 3) goals sutun duzeyinde UPDATE izinleri (K4, K5)
select lives_ok(
  $$update checkpaper.goals
       set baslik = 'Guncel Adim',
           sira = 20,
           arkaplanda_goster = false,
           bitis_tarihi = '2026-12-31'
     where id = current_setting('test.hedef_id')::uuid$$,
  'goals: izinli sutunlar (baslik, sira, arkaplanda_goster, bitis_tarihi) guncellenebilir');

select throws_ok(
  $$update checkpaper.goals set metrik = 'ders_dk' where id = current_setting('test.hedef_id')::uuid$$,
  '42501', null, 'goals: metrik degistirilemez');

select throws_ok(
  $$update checkpaper.goals set periyot = 'haftalik' where id = current_setting('test.hedef_id')::uuid$$,
  '42501', null, 'goals: periyot degistirilemez');

select throws_ok(
  $$update checkpaper.goals set yon = 'en_cok' where id = current_setting('test.hedef_id')::uuid$$,
  '42501', null, 'goals: yon degistirilemez');

-- 4) cihaz_olustur ve devices silme kisiti
select lives_ok(
  $$select set_config('test.lively_id', c.cihaz_id::text, true),
           set_config('test.lively_anahtar', c.anahtar, true)
      from checkpaper.cihaz_olustur('Masaustu Lively', 'lively') as c$$,
  'cihaz_olustur: lively cihazi olusturulur');

select ok(
  current_setting('test.lively_anahtar') ~ '^ck_[0-9a-f]{8}_[0-9a-f]{64}$',
  'cihaz_olustur: uretilen anahtar beklenen hex bicimindedir');

select is(
  (select kapsam from checkpaper.devices where id = current_setting('test.lively_id')::uuid),
  array['okuma', 'isaret_yazma']::text[],
  'cihaz_olustur: lively cihazi okuma + isaret_yazma kapsami alir (M7)');

select lives_ok(
  $$select set_config('test.lively2_id', c.cihaz_id::text, true),
           set_config('test.lively2_anahtar', c.anahtar, true)
      from checkpaper.cihaz_olustur('Laptop Lively', 'lively') as c$$,
  'cihaz_olustur: ikinci lively cihazi olusturulur');

select isnt(
  current_setting('test.lively_anahtar'),
  current_setting('test.lively2_anahtar'),
  'cihaz_olustur: her cagri farkli anahtar uretir');

select lives_ok(
  $$select set_config('test.android_id', c.cihaz_id::text, true),
           set_config('test.android_anahtar', c.anahtar, true)
      from checkpaper.cihaz_olustur('Telefon', 'android') as c$$,
  'cihaz_olustur: android cihazi olusturulur');

select is(
  (select kapsam from checkpaper.devices where id = current_setting('test.android_id')::uuid),
  array['okuma', 'oturum_yazma', 'metrik_yazma']::text[],
  'cihaz_olustur: android cihazi okuma ve yazma kapsamlarini alir (okuma M5a ile eklendi)');

select lives_ok(
  $$select set_config('test.heatmap_id', c.cihaz_id::text, true),
           set_config('test.heatmap_anahtar_bos', (c.anahtar is null)::text, true)
      from checkpaper.cihaz_olustur('PC Heatmap', 'heatmap') as c$$,
  'cihaz_olustur: heatmap cihazi olusturulur');

select is(
  current_setting('test.heatmap_anahtar_bos'),
  'true',
  'cihaz_olustur: heatmap cihazi anahtar dondurmez');

select throws_ok(
  $$select * from checkpaper.cihaz_olustur('Bilinmeyen', 'tablet')$$,
  '23514', null, 'cihaz_olustur: gecersiz cihaz turu reddedilir');

select throws_ok(
  $$delete from checkpaper.devices where id = current_setting('test.lively2_id')::uuid$$,
  '42501', null, 'devices: istemci cihaz silemez (yalnizca iptal edebilir)');

-- authenticated, cihaz_okuma_verisi fonksiyonunu dogrudan cagiramaz
select throws_ok(
  $$select checkpaper.cihaz_okuma_verisi(current_setting('test.lively_anahtar'))$$,
  '42501', null, 'cihaz_okuma_verisi: authenticated rolu cagiramaz');

-- Etkin cihaz siniri (20): su an A'nin 4 etkin cihazi var; 16 tane daha acilinca 21. hata verir
select lives_ok(
  $$select count(*)
      from generate_series(1, 16) as g
      cross join lateral checkpaper.cihaz_olustur('Ek cihaz ' || g::text, 'heatmap') as c$$,
  'cihaz_olustur: 20 etkin cihaz sinirina kadar izin verir');

select throws_ok(
  $$select * from checkpaper.cihaz_olustur('Sinir asimi', 'heatmap')$$,
  '23514', null, 'cihaz_olustur: 20 etkin cihaz siniri asildiginda reddeder');

-- ----------------------------------------------------------------------------
--  Hash dogrulamasi ve service_role ile cihaz_okuma_verisi izolasyon testleri
-- ----------------------------------------------------------------------------
reset role;

select is(
  (select anahtar_hash from checkpaper.devices where id = current_setting('test.lively_id')::uuid),
  sha256(convert_to(current_setting('test.lively_anahtar'), 'UTF8')),
  'cihaz_olustur: DB''deki anahtar_hash uretilen anahtarin SHA-256 ozetidir');

set local role service_role;

select is(
  (select jsonb_array_length(checkpaper.cihaz_okuma_verisi(current_setting('test.lively_anahtar')) -> 'goals')),
  1,
  'cihaz_okuma_verisi: gecerli lively anahtari yalnizca sahibinin 1 hedefini dondurur');

select ok(
  (select son_gorulme is not null from checkpaper.devices where id = current_setting('test.lively_id')::uuid),
  'cihaz_okuma_verisi: basarili okumada son_gorulme guncellenir');

select ok(
  (select checkpaper.cihaz_okuma_verisi(current_setting('test.lively_anahtar'))::text not like '%B gizli hedef%'
      and checkpaper.cihaz_okuma_verisi(current_setting('test.lively_anahtar'))::text not like '%user_id%'),
  'cihaz_okuma_verisi: baska kullanicinin verisini ve user_id alanini sizdirmaz');

-- M5a: android anahtari okuma kapsamini da tasir (M5b hedef okumasi); kapsamsiz cihaz testi m5.test.sql'dedir.
select is(
  checkpaper.cihaz_okuma_verisi(current_setting('test.android_anahtar')) is not null,
  true,
  'cihaz_okuma_verisi: okuma kapsamli android anahtari okuyabilir (M5a)');

-- Cihaz iptal edildikten sonra okuma reddedilir ve bozuk/yanlis anahtarlar null doner
reset role;

update checkpaper.devices
   set iptal_edildi = now()
 where id = current_setting('test.lively_id')::uuid;

set local role service_role;

select ok(
  checkpaper.cihaz_okuma_verisi(current_setting('test.lively_anahtar')) is null
  and checkpaper.cihaz_okuma_verisi('ck_00000000_' || repeat('a', 64)) is null
  and checkpaper.cihaz_okuma_verisi('gecersiz_anahtar') is null,
  'cihaz_okuma_verisi: iptal edilmis, yanlis veya bozuk anahtarlar icin null dondurur');

select * from finish();
rollback;
