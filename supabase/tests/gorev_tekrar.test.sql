-- ============================================================================
--  Görev tekrarı kısıt, tetikleyici, RLS ve okuma verisi testleri (pgTAP).
--  Çalıştırma: `npx supabase test db` (her şey tek işlemde yapılır ve geri alınır).
-- ============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(28);

-- ----------------------------------------------------------------------------
--  Şema ve fonksiyon izinleri
-- ----------------------------------------------------------------------------
select col_type_is('checkpaper', 'gorevler', 'tekrar', 'text',
  'gorevler.tekrar: text tipinde');
select col_is_null('checkpaper', 'gorevler', 'tekrar',
  'gorevler.tekrar: boş bırakılabilir');

select ok(
  not has_function_privilege('public', 'checkpaper.gorev_tekrarla()', 'execute')
    and not has_function_privilege('anon', 'checkpaper.gorev_tekrarla()', 'execute')
    and not has_function_privilege('authenticated', 'checkpaper.gorev_tekrarla()', 'execute'),
  'gorev_tekrarla: public, anon ve authenticated doğrudan çalıştıramaz');

select ok(
  not has_function_privilege('authenticated', 'checkpaper.cihaz_okuma_verisi(text)', 'execute')
    and not has_function_privilege('anon', 'checkpaper.cihaz_okuma_verisi(text)', 'execute')
    and has_function_privilege('service_role', 'checkpaper.cihaz_okuma_verisi(text)', 'execute'),
  'cihaz_okuma_verisi: yalnızca service_role çalıştırır');

-- ----------------------------------------------------------------------------
--  Hazırlık (postgres rolüyle, RLS dışında): A ve B kullanıcıları, A'nın cihazı
--  Not: A'nın ayarlar satırı yok (varsayılan Europe/Istanbul ve 04:00 sınanır).
-- ----------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('e1e1e1e1-1111-4111-8111-111111111111', 'tekrar_a@test.local'),
  ('e2e2e2e2-2222-4222-8222-222222222222', 'tekrar_b@test.local');

insert into checkpaper.devices (id, user_id, ad, tur, kapsam, anahtar_onek, anahtar_hash) values
  ('e1000000-0000-4000-8000-00000000000a', 'e1e1e1e1-1111-4111-8111-111111111111',
   'Tekrar lively', 'lively', '{okuma}', 'ck_e1e1e1e1',
   sha256(convert_to('ck_e1e1e1e1_' || repeat('e1', 32), 'UTF8')));

-- ----------------------------------------------------------------------------
--  A olarak oturum aç (authenticated + RLS)
-- ----------------------------------------------------------------------------
set local role authenticated;
set local "request.jwt.claims" to '{"sub":"e1e1e1e1-1111-4111-8111-111111111111","role":"authenticated"}';

-- Kısıtlar (23514)
select throws_ok(
  $$insert into checkpaper.gorevler (baslik, gun, tekrar)
    values ('Geçersiz değer', ((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date, 'aylik')$$,
  '23514', null, 'tekrar: gunluk/haftalik dışı değer reddedilir');

select throws_ok(
  $$insert into checkpaper.gorevler (baslik, tekrar)
    values ('Tarihsiz günlük', 'gunluk')$$,
  '23514', null, 'tekrar: tarihi olmayan günlük görev reddedilir');

select throws_ok(
  $$insert into checkpaper.gorevler (baslik, tekrar)
    values ('Tarihsiz haftalık', 'haftalik')$$,
  '23514', null, 'tekrar: tarihi olmayan haftalık görev reddedilir');

select throws_ok(
  $$with b as (select ((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date as bugun)
    insert into checkpaper.gorevler (baslik, hafta, tekrar)
    select 'Hafta + günlük', bugun - (extract(isodow from bugun)::integer - 1), 'gunluk' from b$$,
  '23514', null, 'tekrar: hafta planında günlük tekrar reddedilir');

-- Günlük tekrarlayan görev (gun + son_tarih + ayrıntılar)
with b as (select ((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date as bugun)
insert into checkpaper.gorevler (
  id, baslik, is_adi, aciklama, gun, son_tarih, tahmini_dk, zorluk, tekrar
)
select
  'e1000000-0000-4000-8000-000000000001',
  'Günlük tekrar',
  'Rutin',
  'Açıklama metni',
  bugun,
  ((bugun::timestamp + time '18:30') at time zone 'Europe/Istanbul'),
  30,
  'kolay',
  'gunluk'
from b;

select lives_ok(
  $$update checkpaper.gorevler set yapildi = now()
    where id = 'e1000000-0000-4000-8000-000000000001'$$,
  'gorev_tekrarla: authenticated rolüyle RLS altında çalışır');

select is(
  (select tekrar from checkpaper.gorevler where id = 'e1000000-0000-4000-8000-000000000001'),
  null::text,
  'günlük tekrar: biten satırda tekrar NULL olur');

select is(
  (select gun
     from checkpaper.gorevler
    where baslik = 'Günlük tekrar' and yapildi is null and tekrar = 'gunluk'),
  ((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date + 1,
  'günlük tekrar: yeni kopya yarına ve tekrar=gunluk olarak açılır');

select is(
  (select row(is_adi, aciklama, tahmini_dk, zorluk)::text
     from checkpaper.gorevler
    where baslik = 'Günlük tekrar' and yapildi is null),
  row('Rutin'::text, 'Açıklama metni'::text, 30, 'kolay'::text)::text,
  'günlük tekrar: yeni kopya iş adı, açıklama, süre ve zorluğu korur');

select is(
  (select son_tarih at time zone 'Europe/Istanbul'
     from checkpaper.gorevler
    where baslik = 'Günlük tekrar' and yapildi is null),
  (((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date + 1)::timestamp + time '18:30',
  'günlük tekrar: son_tarih duvar saatini koruyarak +1 gün kayar');

-- Geri al + yeniden işaretle ikinci kopya üretmez
update checkpaper.gorevler set yapildi = null
  where id = 'e1000000-0000-4000-8000-000000000001';
update checkpaper.gorevler set yapildi = now()
  where id = 'e1000000-0000-4000-8000-000000000001';

select is(
  (select count(*) from checkpaper.gorevler where baslik = 'Günlük tekrar'),
  2::bigint,
  'tekrar: işareti geri alıp yeniden işaretlemek ikinci kopya üretmez');

-- Tekrarsız görev kopya üretmez
with b as (select ((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date as bugun)
insert into checkpaper.gorevler (id, baslik, gun)
select 'e1000000-0000-4000-8000-000000000002', 'Tekrarsız', bugun from b;

update checkpaper.gorevler set yapildi = now()
  where id = 'e1000000-0000-4000-8000-000000000002';

select is(
  (select count(*) from checkpaper.gorevler where baslik = 'Tekrarsız'),
  1::bigint,
  'tekrarsız görev bitince yeni kopya üretmez');

-- Haftalık tekrar (gun)
with b as (select ((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date as bugun)
insert into checkpaper.gorevler (id, baslik, gun, tekrar)
select 'e1000000-0000-4000-8000-000000000003', 'Haftalık gün', bugun, 'haftalik' from b;

update checkpaper.gorevler set yapildi = now()
  where id = 'e1000000-0000-4000-8000-000000000003';

select is(
  (select gun
     from checkpaper.gorevler
    where baslik = 'Haftalık gün' and yapildi is null and tekrar = 'haftalik'),
  ((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date + 7,
  'haftalık (gun): yeni kopya +7 güne açılır');

-- Haftalık tekrar (hafta: bu hafta -> gelecek hafta)
with b as (select ((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date as bugun)
insert into checkpaper.gorevler (id, baslik, hafta, tekrar)
select
  'e1000000-0000-4000-8000-000000000004',
  'Haftalık hafta',
  bugun - (extract(isodow from bugun)::integer - 1),
  'haftalik'
from b;

update checkpaper.gorevler set yapildi = now()
  where id = 'e1000000-0000-4000-8000-000000000004';

select is(
  (select hafta
     from checkpaper.gorevler
    where baslik = 'Haftalık hafta' and yapildi is null and gun is null and tekrar = 'haftalik'),
  (select (bugun - (extract(isodow from bugun)::integer - 1)) + 7
     from (select ((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date as bugun) as b),
  'haftalık (hafta): yeni kopya gelecek haftanın pazartesine açılır');

-- Gecikmiş haftalık (hafta: 3 hafta önce -> bu haftanın pazartesi)
with b as (select ((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date as bugun)
insert into checkpaper.gorevler (id, baslik, hafta, tekrar)
select
  'e1000000-0000-4000-8000-000000000005',
  'Gecikmiş hafta',
  (bugun - (extract(isodow from bugun)::integer - 1)) - 21,
  'haftalik'
from b;

update checkpaper.gorevler set yapildi = now()
  where id = 'e1000000-0000-4000-8000-000000000005';

select is(
  (select hafta
     from checkpaper.gorevler
    where baslik = 'Gecikmiş hafta' and yapildi is null and gun is null and tekrar = 'haftalik'),
  (select bugun - (extract(isodow from bugun)::integer - 1)
     from (select ((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date as bugun) as b),
  'gecikmiş haftalık (hafta): yeni kopya bu haftanın pazartesine atlar');

-- Yalnızca son_tarih ile tekrarlayan görev
with b as (select ((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date as bugun)
insert into checkpaper.gorevler (id, baslik, son_tarih, tekrar)
select
  'e1000000-0000-4000-8000-000000000006',
  'Yalnız son tarih',
  ((bugun::timestamp + time '21:15') at time zone 'Europe/Istanbul'),
  'gunluk'
from b;

update checkpaper.gorevler set yapildi = now()
  where id = 'e1000000-0000-4000-8000-000000000006';

select is(
  (select son_tarih at time zone 'Europe/Istanbul'
     from checkpaper.gorevler
    where baslik = 'Yalnız son tarih' and yapildi is null and gun is null and hafta is null and tekrar = 'gunluk'),
  (((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date + 1)::timestamp + time '21:15',
  'yalnızca son_tarih: duvar saati korunarak +1 gün kayar');

-- Çok gecikmiş günlük görev (1000 gün önce -> yarın)
with b as (select ((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date as bugun)
insert into checkpaper.gorevler (id, baslik, gun, tekrar)
select 'e1000000-0000-4000-8000-000000000007', 'Çok gecikmiş günlük', bugun - 1000, 'gunluk' from b;

update checkpaper.gorevler set yapildi = now()
  where id = 'e1000000-0000-4000-8000-000000000007';

select is(
  (select gun
     from checkpaper.gorevler
    where baslik = 'Çok gecikmiş günlük' and yapildi is null and tekrar = 'gunluk'),
  ((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date + 1,
  'çok gecikmiş günlük: aritmetik öteleme doğrudan yarına atlar');

-- Çok gecikmiş haftalık (gun, 700 gün önce -> bugün + 7)
with b as (select ((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date as bugun)
insert into checkpaper.gorevler (id, baslik, gun, tekrar)
select 'e1000000-0000-4000-8000-000000000008', 'Çok gecikmiş haftalık', bugun - 700, 'haftalik' from b;

update checkpaper.gorevler set yapildi = now()
  where id = 'e1000000-0000-4000-8000-000000000008';

select is(
  (select gun
     from checkpaper.gorevler
    where baslik = 'Çok gecikmiş haftalık' and yapildi is null and tekrar = 'haftalik'),
  ((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date + 7,
  'çok gecikmiş haftalık (gun): tam 100 hafta gecikmede bugün + 7 olur');

-- 10 gün gecikmiş haftalık (gun): hafta içi günü korunur (bugün + 4)
with b as (select ((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date as bugun)
insert into checkpaper.gorevler (id, baslik, gun, tekrar)
select 'e1000000-0000-4000-8000-000000000009', 'Hafta içi korunur', bugun - 10, 'haftalik' from b;

update checkpaper.gorevler set yapildi = now()
  where id = 'e1000000-0000-4000-8000-000000000009';

select is(
  (select gun
     from checkpaper.gorevler
    where baslik = 'Hafta içi korunur' and yapildi is null and tekrar = 'haftalik'),
  ((now() at time zone 'Europe/Istanbul') - interval '4 hours')::date + 4,
  'gecikmiş haftalık (gun): hafta içi günü korunarak bugünden sonraya atlar');

-- ----------------------------------------------------------------------------
--  cihaz_okuma_verisi: gorevler kapsamı ve gizlilik (aciklama yok, B yok, >8 gün yok)
-- ----------------------------------------------------------------------------
reset role;

insert into checkpaper.gorevler (id, user_id, baslik, aciklama, yapildi) values
  ('e1000000-0000-4000-8000-000000000010', 'e1e1e1e1-1111-4111-8111-111111111111',
   'Eski biten', 'Gizli 1', now() - interval '9 days'),
  ('e1000000-0000-4000-8000-000000000011', 'e1e1e1e1-1111-4111-8111-111111111111',
   'Yakın biten', 'Gizli 2', now() - interval '7 days'),
  ('e2000000-0000-4000-8000-000000000001', 'e2e2e2e2-2222-4222-8222-222222222222',
   'B görevi', 'B gizli', null);

set local role service_role;

select is(
  jsonb_typeof(checkpaper.cihaz_okuma_verisi('ck_e1e1e1e1_' || repeat('e1', 32)) -> 'gorevler'),
  'array',
  'okuma verisi: gorevler dizisi vardır');

select ok(
  not exists (
    select 1
      from jsonb_array_elements(
        checkpaper.cihaz_okuma_verisi('ck_e1e1e1e1_' || repeat('e1', 32)) -> 'gorevler'
      ) as elem
     where elem ? 'aciklama'
  ),
  'okuma verisi: aciklama alanı hiçbir görevde gönderilmez');

select ok(
  not exists (
    select 1
      from jsonb_array_elements(
        checkpaper.cihaz_okuma_verisi('ck_e1e1e1e1_' || repeat('e1', 32)) -> 'gorevler'
      ) as elem
     where elem ->> 'id' = 'e2000000-0000-4000-8000-000000000001'
  ),
  'okuma verisi: başka kullanıcının görevi gelmez');

select ok(
  not exists (
    select 1
      from jsonb_array_elements(
        checkpaper.cihaz_okuma_verisi('ck_e1e1e1e1_' || repeat('e1', 32)) -> 'gorevler'
      ) as elem
     where elem ->> 'id' = 'e1000000-0000-4000-8000-000000000010'
  ),
  'okuma verisi: 8 günden eski bitmiş görev gelmez');

select ok(
  exists (
    select 1
      from jsonb_array_elements(
        checkpaper.cihaz_okuma_verisi('ck_e1e1e1e1_' || repeat('e1', 32)) -> 'gorevler'
      ) as elem
     where elem ->> 'id' = 'e1000000-0000-4000-8000-000000000011'
  ),
  'okuma verisi: son 8 günde biten görev gelir');

select is(
  (select array_agg(k order by k collate "C")
     from jsonb_object_keys(
       (select elem
          from jsonb_array_elements(
            checkpaper.cihaz_okuma_verisi('ck_e1e1e1e1_' || repeat('e1', 32)) -> 'gorevler'
          ) as elem
         where elem ->> 'baslik' = 'Günlük tekrar' and elem ->> 'tekrar' = 'gunluk'
         limit 1)
     ) as k),
  array['baslik', 'gun', 'hafta', 'id', 'is_adi', 'olusturuldu', 'son_tarih', 'tahmini_dk', 'tekrar', 'yapildi', 'zorluk']::text[],
  'okuma verisi: görev öğesi sözleşmedeki tam 11 alanı taşır');

reset role;

select * from finish();
rollback;
