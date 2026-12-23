-- ============================================================================
--  M5a testleri (pgTAP): android cihaz anahtari ile oturum ve metrik yazma.
--  Calistirma: `npx supabase test db`
-- ============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(54);

-- ----------------------------------------------------------------------------
--  Hazirlik: kullanicilar A ve B, cihazlar ve bilinen anahtarlar
--   KA: A android (okuma + oturum_yazma + metrik_yazma)
--   KO: A android yalnizca oturum_yazma
--   KM: A android yalnizca metrik_yazma
--   KL: A lively (okuma)
--   KI: A android, iptal edilmis
--   KB: B android (tam kapsam)
-- ----------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('a5a5a5a5-0000-4000-8000-000000000001', 'm5_a@test.local'),
  ('b5b5b5b5-0000-4000-8000-000000000002', 'm5_b@test.local');

insert into checkpaper.ayarlar (user_id) values
  ('a5a5a5a5-0000-4000-8000-000000000001'),
  ('b5b5b5b5-0000-4000-8000-000000000002');

insert into checkpaper.devices (id, user_id, ad, tur, kapsam, anahtar_onek, anahtar_hash, iptal_edildi) values
  ('a5000000-0000-4000-8000-00000000000a', 'a5a5a5a5-0000-4000-8000-000000000001', 'A telefon', 'android',
   '{okuma,oturum_yazma,metrik_yazma}', 'ck_aaaaaaa1',
   sha256(convert_to('ck_aaaaaaa1_' || repeat('a1', 32), 'UTF8')), null),
  ('a5000000-0000-4000-8000-00000000000b', 'a5a5a5a5-0000-4000-8000-000000000001', 'A yalniz oturum', 'android',
   '{oturum_yazma}', 'ck_aaaaaaa2',
   sha256(convert_to('ck_aaaaaaa2_' || repeat('a2', 32), 'UTF8')), null),
  ('a5000000-0000-4000-8000-00000000000c', 'a5a5a5a5-0000-4000-8000-000000000001', 'A yalniz metrik', 'android',
   '{metrik_yazma}', 'ck_aaaaaaa3',
   sha256(convert_to('ck_aaaaaaa3_' || repeat('a3', 32), 'UTF8')), null),
  ('a5000000-0000-4000-8000-00000000000d', 'a5a5a5a5-0000-4000-8000-000000000001', 'A lively', 'lively',
   '{okuma}', 'ck_aaaaaaa4',
   sha256(convert_to('ck_aaaaaaa4_' || repeat('a4', 32), 'UTF8')), null),
  ('a5000000-0000-4000-8000-00000000000e', 'a5a5a5a5-0000-4000-8000-000000000001', 'A iptal', 'android',
   '{okuma,oturum_yazma,metrik_yazma}', 'ck_aaaaaaa5',
   sha256(convert_to('ck_aaaaaaa5_' || repeat('a5', 32), 'UTF8')), now()),
  ('b5000000-0000-4000-8000-00000000000a', 'b5b5b5b5-0000-4000-8000-000000000002', 'B telefon', 'android',
   '{okuma,oturum_yazma,metrik_yazma}', 'ck_bbbbbbb1',
   sha256(convert_to('ck_bbbbbbb1_' || repeat('b1', 32), 'UTF8')), null);

-- ----------------------------------------------------------------------------
--  1. Izinler
-- ----------------------------------------------------------------------------
select has_function('checkpaper', 'android_oturum_yaz', array['text', 'jsonb'], 'android_oturum_yaz var');
select has_function('checkpaper', 'android_metrik_yaz', array['text', 'jsonb'], 'android_metrik_yaz var');

select ok(
  not has_function_privilege('anon', 'checkpaper.android_oturum_yaz(text, jsonb)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'checkpaper.android_oturum_yaz(text, jsonb)', 'EXECUTE')
  and has_function_privilege('service_role', 'checkpaper.android_oturum_yaz(text, jsonb)', 'EXECUTE'),
  'android_oturum_yaz: yalnizca service_role calistirabilir'
);
select ok(
  not has_function_privilege('anon', 'checkpaper.android_metrik_yaz(text, jsonb)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'checkpaper.android_metrik_yaz(text, jsonb)', 'EXECUTE')
  and has_function_privilege('service_role', 'checkpaper.android_metrik_yaz(text, jsonb)', 'EXECUTE'),
  'android_metrik_yaz: yalnizca service_role calistirabilir'
);

-- ----------------------------------------------------------------------------
--  2. cihaz_olustur: android anahtari okuma kapsamini da tasir; uctan uca kullanim
-- ----------------------------------------------------------------------------
create temp table m5_uretilen (tur text, anahtar text, cihaz_id uuid);
grant all on m5_uretilen to authenticated, service_role;

set local role authenticated;
set local "request.jwt.claims" to '{"sub":"a5a5a5a5-0000-4000-8000-000000000001","role":"authenticated"}';

insert into m5_uretilen (tur, cihaz_id, anahtar)
select 'android', cihaz_id, anahtar from checkpaper.cihaz_olustur('Uretilen telefon', 'android');
insert into m5_uretilen (tur, cihaz_id, anahtar)
select 'lively', cihaz_id, anahtar from checkpaper.cihaz_olustur('Uretilen lively', 'lively');

select is(
  (select kapsam from checkpaper.devices where id = (select cihaz_id from m5_uretilen where tur = 'android')),
  array['okuma', 'oturum_yazma', 'metrik_yazma']::text[],
  'cihaz_olustur: android kapsami okuma, oturum_yazma ve metrik_yazma icerir'
);

select is(
  (select kapsam from checkpaper.devices
    where id = (select cihaz_id from m5_uretilen where tur = 'lively')),
  array['okuma', 'isaret_yazma']::text[],
  'cihaz_olustur: lively kapsami okuma + isaret_yazma (M7)'
);

reset role;

-- ----------------------------------------------------------------------------
--  3. android_oturum_yaz
-- ----------------------------------------------------------------------------
set local role service_role;

select is(
  checkpaper.android_oturum_yaz(
    'ck_aaaaaaa1_' || repeat('a1', 32),
    jsonb_build_array(
      jsonb_build_object('id', repeat('01', 32), 'kategori', 'sosyal', 'uygulama', 'com.instagram.android',
        'baslangic', now() - interval '3 hours', 'bitis', now() - interval '2 hours 50 minutes'),
      jsonb_build_object('id', repeat('02', 32), 'kategori', 'diger', 'uygulama', 'com.google.android.youtube',
        'baslangic', now() - interval '2 hours', 'bitis', now() - interval '1 hour 55 minutes')
    )
  ),
  2,
  'android_oturum_yaz: iki yeni oturum yazar ve 2 doner'
);

select is(
  (select count(*) from checkpaper.sessions
    where cihaz_id = 'a5000000-0000-4000-8000-00000000000a'
      and user_id = 'a5a5a5a5-0000-4000-8000-000000000001'),
  2::bigint,
  'android_oturum_yaz: satirlar anahtarin sahibi ve cihazina baglanir'
);

select ok(
  (select son_gorulme is not null and son_gorulme >= now() - interval '1 minute'
     from checkpaper.devices where id = 'a5000000-0000-4000-8000-00000000000a'),
  'android_oturum_yaz: basarida devices.son_gorulme guncellenir'
);

select is(
  checkpaper.android_oturum_yaz(
    'ck_aaaaaaa1_' || repeat('a1', 32),
    jsonb_build_array(
      jsonb_build_object('id', repeat('01', 32), 'kategori', 'sosyal', 'uygulama', 'com.instagram.android',
        'baslangic', now() - interval '3 hours', 'bitis', now() - interval '2 hours 50 minutes')
    )
  ),
  0,
  'android_oturum_yaz: ayni veriyle tekrar gonderim satir degistirmez (idempotent)'
);

select is(
  checkpaper.android_oturum_yaz(
    'ck_aaaaaaa1_' || repeat('a1', 32),
    jsonb_build_array(
      jsonb_build_object('id', repeat('01', 32), 'kategori', 'sosyal', 'uygulama', 'com.instagram.android',
        'baslangic', now() - interval '3 hours', 'bitis', now() - interval '2 hours 40 minutes')
    )
  ),
  1,
  'android_oturum_yaz: surmekte olan oturumun bitisi ayni kimlikle guncellenir'
);

select is(
  (select count(*) from checkpaper.sessions where cihaz_id = 'a5000000-0000-4000-8000-00000000000a'),
  2::bigint,
  'android_oturum_yaz: upsert satir cogaltmaz'
);

-- Ayni istekte tekrarlanan kimlik tek satira iner
select is(
  checkpaper.android_oturum_yaz(
    'ck_aaaaaaa1_' || repeat('a1', 32),
    jsonb_build_array(
      jsonb_build_object('id', repeat('03', 32), 'kategori', 'sosyal', 'uygulama', 'com.twitter.android',
        'baslangic', now() - interval '1 hour', 'bitis', now() - interval '59 minutes'),
      jsonb_build_object('id', repeat('03', 32), 'kategori', 'sosyal', 'uygulama', 'com.twitter.android',
        'baslangic', now() - interval '1 hour', 'bitis', now() - interval '58 minutes')
    )
  ),
  1,
  'android_oturum_yaz: ayni istekte tekrarlanan kimlik tek satira iner'
);

-- Izin listesinde olmayan uygulama adi: satir kabul edilir, uygulama null kalir
select is(
  checkpaper.android_oturum_yaz(
    'ck_aaaaaaa1_' || repeat('a1', 32),
    jsonb_build_array(
      jsonb_build_object('id', repeat('04', 32), 'kategori', 'sosyal', 'uygulama', 'com.ornek.bilinmeyen',
        'baslangic', now() - interval '30 minutes', 'bitis', now() - interval '25 minutes')
    )
  ),
  1,
  'android_oturum_yaz: izin listesinde olmayan uygulamali oturum yine yazilir'
);
select is(
  (select uygulama from checkpaper.sessions where kaynak_oturum_id = repeat('04', 32)),
  null::text,
  'android_oturum_yaz: izin listesinde olmayan uygulama adi buluta gitmez (null)'
);

-- Bos dizi: anahtari dogrular ve 0 doner
select is(
  checkpaper.android_oturum_yaz('ck_aaaaaaa1_' || repeat('a1', 32), '[]'::jsonb),
  0,
  'android_oturum_yaz: bos dizi gecerlidir ve 0 doner'
);

-- Gecersiz anahtarlar tek tip null doner
select is(
  checkpaper.android_oturum_yaz('ck_aaaaaaa1_' || repeat('ff', 32), '[]'::jsonb),
  null::integer,
  'android_oturum_yaz: yanlis gizli null doner'
);
select is(
  checkpaper.android_oturum_yaz('ck_zzzzzzzz_' || repeat('a1', 32), '[]'::jsonb),
  null::integer,
  'android_oturum_yaz: bilinmeyen onek null doner'
);
select is(
  checkpaper.android_oturum_yaz('ck_kisa', '[]'::jsonb),
  null::integer,
  'android_oturum_yaz: bicimi bozuk anahtar null doner'
);
select is(
  checkpaper.android_oturum_yaz(null, '[]'::jsonb),
  null::integer,
  'android_oturum_yaz: null anahtar null doner'
);
select is(
  checkpaper.android_oturum_yaz('ck_aaaaaaa5_' || repeat('a5', 32), '[]'::jsonb),
  null::integer,
  'android_oturum_yaz: iptal edilmis cihazin anahtari null doner'
);
select is(
  checkpaper.android_oturum_yaz('ck_aaaaaaa4_' || repeat('a4', 32), '[]'::jsonb),
  null::integer,
  'android_oturum_yaz: lively anahtari (android degil, kapsamsiz) null doner'
);
select is(
  checkpaper.android_oturum_yaz('ck_aaaaaaa3_' || repeat('a3', 32), '[]'::jsonb),
  null::integer,
  'android_oturum_yaz: oturum_yazma kapsami olmayan anahtar null doner'
);

-- cihaz_okuma_verisi: android anahtari artik okuyabilir; yalniz yazma kapsamli anahtar okuyamaz
select is(
  checkpaper.cihaz_okuma_verisi('ck_aaaaaaa1_' || repeat('a1', 32)) is not null,
  true,
  'cihaz_okuma_verisi: okuma kapsamli android anahtari okuyabilir'
);
select is(
  checkpaper.cihaz_okuma_verisi('ck_aaaaaaa2_' || repeat('a2', 32)),
  null::jsonb,
  'cihaz_okuma_verisi: okuma kapsami olmayan android anahtari null doner'
);

-- Gecersiz govdeler check_violation (23514)
select throws_ok(
  $$select checkpaper.android_oturum_yaz('ck_aaaaaaa1_' || repeat('a1', 32), '{"a":1}'::jsonb)$$,
  '23514', null, 'android_oturum_yaz: dizi olmayan govde reddedilir'
);
select throws_ok(
  $$select checkpaper.android_oturum_yaz('ck_aaaaaaa1_' || repeat('a1', 32),
      jsonb_build_array(jsonb_build_object('id', repeat('05', 32), 'kategori', 'sosyal')))$$,
  '23514', null, 'android_oturum_yaz: eksik alanli satir reddedilir'
);
select throws_ok(
  $$select checkpaper.android_oturum_yaz('ck_aaaaaaa1_' || repeat('a1', 32),
      jsonb_build_array(jsonb_build_object('id', 'serbest metin', 'kategori', 'sosyal', 'uygulama', null,
        'baslangic', now() - interval '10 minutes', 'bitis', now() - interval '5 minutes')))$$,
  '23514', null, 'android_oturum_yaz: UUID ya da hex olmayan oturum kimligi reddedilir'
);
select throws_ok(
  $$select checkpaper.android_oturum_yaz('ck_aaaaaaa1_' || repeat('a1', 32),
      jsonb_build_array(jsonb_build_object('id', repeat('06', 32), 'kategori', 'oyun', 'uygulama', null,
        'baslangic', now() - interval '10 minutes', 'bitis', now() - interval '5 minutes')))$$,
  '23514', null, 'android_oturum_yaz: gecersiz kategori reddedilir'
);
select throws_ok(
  $$select checkpaper.android_oturum_yaz('ck_aaaaaaa1_' || repeat('a1', 32),
      jsonb_build_array(jsonb_build_object('id', repeat('07', 32), 'kategori', 'sosyal', 'uygulama', null,
        'baslangic', now() - interval '5 minutes', 'bitis', now() - interval '5 minutes')))$$,
  '23514', null, 'android_oturum_yaz: sifir sureli oturum reddedilir'
);
select throws_ok(
  $$select checkpaper.android_oturum_yaz('ck_aaaaaaa1_' || repeat('a1', 32),
      jsonb_build_array(jsonb_build_object('id', repeat('08', 32), 'kategori', 'sosyal', 'uygulama', null,
        'baslangic', now() + interval '1 hour', 'bitis', now() + interval '2 hours')))$$,
  '23514', null, 'android_oturum_yaz: gelecekteki oturum reddedilir'
);
select throws_ok(
  $$select checkpaper.android_oturum_yaz('ck_aaaaaaa1_' || repeat('a1', 32),
      (select jsonb_agg(jsonb_build_object('id', lpad(g::text, 32, '0'), 'kategori', 'sosyal', 'uygulama', null,
          'baslangic', now() - interval '10 minutes', 'bitis', now() - interval '5 minutes'))
         from generate_series(1, 201) as g))$$,
  '23514', null, 'android_oturum_yaz: 200 oturumdan fazlasi reddedilir'
);

-- ----------------------------------------------------------------------------
--  4. android_metrik_yaz
-- ----------------------------------------------------------------------------
select is(
  checkpaper.android_metrik_yaz(
    'ck_aaaaaaa1_' || repeat('a1', 32),
    jsonb_build_array(
      jsonb_build_object('tarih', (now() at time zone 'Europe/Istanbul')::date, 'metrik', 'adim', 'deger', 5000),
      jsonb_build_object('tarih', (now() at time zone 'Europe/Istanbul')::date, 'metrik', 'uyku_dk', 'deger', 420)
    )
  ),
  2,
  'android_metrik_yaz: adim ve uyku_dk satirlarini yazar'
);

select is(
  (select kaynak from checkpaper.daily_metrics
    where user_id = 'a5a5a5a5-0000-4000-8000-000000000001' and metrik = 'adim'),
  'health_connect',
  'android_metrik_yaz: kaynak her zaman health_connect'
);

select is(
  checkpaper.android_metrik_yaz(
    'ck_aaaaaaa1_' || repeat('a1', 32),
    jsonb_build_array(
      jsonb_build_object('tarih', (now() at time zone 'Europe/Istanbul')::date, 'metrik', 'adim', 'deger', 3000)
    )
  ),
  0,
  'android_metrik_yaz: daha dusuk deger mevcut degeri ezmez (greatest)'
);
select is(
  (select deger from checkpaper.daily_metrics
    where user_id = 'a5a5a5a5-0000-4000-8000-000000000001' and metrik = 'adim'),
  5000::numeric,
  'android_metrik_yaz: gun ici toplam dusmez'
);

select is(
  checkpaper.android_metrik_yaz(
    'ck_aaaaaaa1_' || repeat('a1', 32),
    jsonb_build_array(
      jsonb_build_object('tarih', (now() at time zone 'Europe/Istanbul')::date, 'metrik', 'adim', 'deger', 7000),
      jsonb_build_object('tarih', (now() at time zone 'Europe/Istanbul')::date, 'metrik', 'adim', 'deger', 6500)
    )
  ),
  1,
  'android_metrik_yaz: tekrarlanan (tarih, metrik) en buyuk degerle yazilir ve artis kabul edilir'
);
select is(
  (select deger from checkpaper.daily_metrics
    where user_id = 'a5a5a5a5-0000-4000-8000-000000000001' and metrik = 'adim'),
  7000::numeric,
  'android_metrik_yaz: deger artinca guncellenir'
);

select ok(
  (select son_gorulme >= now() - interval '1 minute'
     from checkpaper.devices where id = 'a5000000-0000-4000-8000-00000000000a'),
  'android_metrik_yaz: basarida devices.son_gorulme guncellenir'
);

select is(
  checkpaper.android_metrik_yaz('ck_aaaaaaa2_' || repeat('a2', 32), '[]'::jsonb),
  null::integer,
  'android_metrik_yaz: metrik_yazma kapsami olmayan anahtar null doner'
);
select is(
  checkpaper.android_metrik_yaz('ck_aaaaaaa5_' || repeat('a5', 32), '[]'::jsonb),
  null::integer,
  'android_metrik_yaz: iptal edilmis anahtar null doner'
);
select is(
  checkpaper.android_metrik_yaz('ck_aaaaaaa1_' || repeat('ff', 32), '[]'::jsonb),
  null::integer,
  'android_metrik_yaz: yanlis gizli null doner'
);

select throws_ok(
  $$select checkpaper.android_metrik_yaz('ck_aaaaaaa1_' || repeat('a1', 32),
      jsonb_build_array(jsonb_build_object('tarih', (now() at time zone 'Europe/Istanbul')::date,
        'metrik', 'ders_dk', 'deger', 10)))$$,
  '23514', null, 'android_metrik_yaz: beyaz liste disi metrik reddedilir'
);
select throws_ok(
  $$select checkpaper.android_metrik_yaz('ck_aaaaaaa1_' || repeat('a1', 32),
      jsonb_build_array(jsonb_build_object('tarih', (now() at time zone 'Europe/Istanbul')::date - 40,
        'metrik', 'adim', 'deger', 10)))$$,
  '23514', null, 'android_metrik_yaz: 35 gunden eski tarih reddedilir'
);
select throws_ok(
  $$select checkpaper.android_metrik_yaz('ck_aaaaaaa1_' || repeat('a1', 32),
      jsonb_build_array(jsonb_build_object('tarih', (now() at time zone 'Europe/Istanbul')::date + 3,
        'metrik', 'adim', 'deger', 10)))$$,
  '23514', null, 'android_metrik_yaz: ileri tarih reddedilir'
);
select throws_ok(
  $$select checkpaper.android_metrik_yaz('ck_aaaaaaa1_' || repeat('a1', 32),
      jsonb_build_array(jsonb_build_object('tarih', (now() at time zone 'Europe/Istanbul')::date,
        'metrik', 'adim', 'deger', -1)))$$,
  '23514', null, 'android_metrik_yaz: negatif deger reddedilir'
);
select throws_ok(
  $$select checkpaper.android_metrik_yaz('ck_aaaaaaa1_' || repeat('a1', 32),
      jsonb_build_array(jsonb_build_object('tarih', (now() at time zone 'Europe/Istanbul')::date,
        'metrik', 'adim', 'deger', 200001)))$$,
  '23514', null, 'android_metrik_yaz: adim ust siniri asilamaz'
);
select throws_ok(
  $$select checkpaper.android_metrik_yaz('ck_aaaaaaa1_' || repeat('a1', 32),
      jsonb_build_array(jsonb_build_object('tarih', (now() at time zone 'Europe/Istanbul')::date,
        'metrik', 'uyku_dk', 'deger', 1441)))$$,
  '23514', null, 'android_metrik_yaz: uyku_dk ust siniri (1440) asilamaz'
);
select throws_ok(
  $$select checkpaper.android_metrik_yaz('ck_aaaaaaa1_' || repeat('a1', 32), '"adim"'::jsonb)$$,
  '23514', null, 'android_metrik_yaz: dizi olmayan govde reddedilir'
);

-- ----------------------------------------------------------------------------
--  5. Izolasyon: B'nin anahtari yalnizca B'ye yazar; A'nin verisine dokunmaz
-- ----------------------------------------------------------------------------
select is(
  checkpaper.android_oturum_yaz(
    'ck_bbbbbbb1_' || repeat('b1', 32),
    jsonb_build_array(
      jsonb_build_object('id', repeat('01', 32), 'kategori', 'sosyal', 'uygulama', 'com.instagram.android',
        'baslangic', now() - interval '4 hours', 'bitis', now() - interval '3 hours 50 minutes')
    )
  ),
  1,
  'izolasyon: B ayni oturum kimligini kendi cihazinda ayri satir olarak yazar'
);

reset role;

select is(
  (select count(*) from checkpaper.sessions where user_id = 'b5b5b5b5-0000-4000-8000-000000000002'),
  1::bigint,
  'izolasyon: B''nin anahtari yalnizca B''nin satirini yazar'
);
select is(
  (select count(*) from checkpaper.sessions
    where cihaz_id = 'a5000000-0000-4000-8000-00000000000a'
      and kaynak_oturum_id = repeat('01', 32)
      and bitis = now() - interval '2 hours 40 minutes'),
  1::bigint,
  'izolasyon: A''nin oturumu B''nin yazmasindan etkilenmez'
);

-- Uretilen anahtar (cihaz_olustur) uctan uca calisir
set local role service_role;
select is(
  checkpaper.android_oturum_yaz(
    (select anahtar from m5_uretilen where tur = 'android'),
    jsonb_build_array(
      jsonb_build_object('id', repeat('09', 32), 'kategori', 'sosyal', 'uygulama', 'com.zhiliaoapp.musically',
        'baslangic', now() - interval '20 minutes', 'bitis', now() - interval '10 minutes')
    )
  ),
  1,
  'uctan uca: cihaz_olustur ile uretilen anahtar android_oturum_yaz ile calisir'
);
reset role;

select is(
  (select user_id from checkpaper.sessions where kaynak_oturum_id = repeat('09', 32)),
  'a5a5a5a5-0000-4000-8000-000000000001'::uuid,
  'uctan uca: yazilan oturum anahtarin sahibine aittir'
);

select * from finish();
rollback;
