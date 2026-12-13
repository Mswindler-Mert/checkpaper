-- ============================================================================
--  M3 testleri (pgTAP): entegrasyon ayarlari, metrik_esitle, cekici_tetikle ve cron isi.
--  Calistirma: `npx supabase test db`
--
--  pg_cron / pg_net / Vault yerel ortamda yoksa ilgili kontroller kosullu gecer (migration da kirilmaz).
-- ============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(42);

-- ----------------------------------------------------------------------------
--  Hazirlik: kullanicilar A ve B
-- ----------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('77777777-7777-4777-8777-777777777777', 'm3_a@test.local'),
  ('88888888-8888-4888-8888-888888888888', 'm3_b@test.local');

insert into checkpaper.ayarlar (user_id) values
  ('77777777-7777-4777-8777-777777777777'),
  ('88888888-8888-4888-8888-888888888888');

-- ----------------------------------------------------------------------------
--  1. ayarlar: yeni sutunlar, varsayilanlar ve kisitlar
-- ----------------------------------------------------------------------------
select has_column('checkpaper', 'ayarlar', 'chess_com_kullanici', 'ayarlar: chess_com_kullanici sutunu var');
select has_column('checkpaper', 'ayarlar', 'hevy_etkin', 'ayarlar: hevy_etkin sutunu var');

select is(
  (select hevy_etkin from checkpaper.ayarlar where user_id = '77777777-7777-4777-8777-777777777777'),
  false,
  'ayarlar: hevy_etkin varsayilan olarak kapalidir'
);
select is(
  (select chess_com_kullanici from checkpaper.ayarlar where user_id = '77777777-7777-4777-8777-777777777777'),
  null::text,
  'ayarlar: chess_com_kullanici varsayilan olarak bostur'
);

set local role authenticated;
set local "request.jwt.claims" to '{"sub":"77777777-7777-4777-8777-777777777777","role":"authenticated"}';

select lives_ok(
  $$update checkpaper.ayarlar set chess_com_kullanici = 'Mert_Satranc-1', hevy_etkin = true$$,
  'ayarlar: A gecerli Chess.com adini ve hevy_etkin degerini kendi satirina yazar'
);

select throws_ok(
  $$update checkpaper.ayarlar set chess_com_kullanici = 'ab'$$,
  '23514', null, 'ayarlar: 3 karakterden kisa Chess.com adi reddedilir'
);
select throws_ok(
  $$update checkpaper.ayarlar set chess_com_kullanici = 'mert satranc'$$,
  '23514', null, 'ayarlar: bosluklu Chess.com adi reddedilir'
);
select throws_ok(
  $$update checkpaper.ayarlar set chess_com_kullanici = '../etc/passwd'$$,
  '23514', null, 'ayarlar: yol karakterli Chess.com adi reddedilir'
);
select throws_ok(
  $$update checkpaper.ayarlar set chess_com_kullanici = repeat('a', 26)$$,
  '23514', null, 'ayarlar: 25 karakterden uzun Chess.com adi reddedilir'
);

select is(
  (select count(*) from checkpaper.ayarlar),
  1::bigint,
  'ayarlar: A, B''nin entegrasyon ayarlarini goremez'
);

update checkpaper.ayarlar set hevy_etkin = true
 where user_id = '88888888-8888-4888-8888-888888888888';

reset role;

select is(
  (select hevy_etkin from checkpaper.ayarlar where user_id = '88888888-8888-4888-8888-888888888888'),
  false,
  'ayarlar: A, B''nin hevy_etkin degerini degistiremez'
);

-- ----------------------------------------------------------------------------
--  2. metrik_esitle: izinler
-- ----------------------------------------------------------------------------
select ok(
  not has_function_privilege('anon', 'checkpaper.metrik_esitle(uuid, text, text[], date, date, jsonb, boolean)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'checkpaper.metrik_esitle(uuid, text, text[], date, date, jsonb, boolean)', 'EXECUTE'),
  'metrik_esitle: anon ve authenticated calistiramaz'
);
select ok(
  has_function_privilege('service_role', 'checkpaper.metrik_esitle(uuid, text, text[], date, date, jsonb, boolean)', 'EXECUTE'),
  'metrik_esitle: service_role calistirabilir'
);

-- ----------------------------------------------------------------------------
--  3. metrik_esitle: upsert, idempotans, eksik satir temizligi, izolasyon
-- ----------------------------------------------------------------------------

-- Onceden var olan satirlar (esitleme penceresi: 2026-12-10 .. 2026-12-14)
insert into checkpaper.daily_metrics (user_id, tarih, metrik, kaynak, deger) values
  -- A: pencerede gelmeyecek eski chess_com satiri (silinmeli)
  ('77777777-7777-4777-8777-777777777777', '2026-12-11', 'satranc_oyun', 'chess_com', 9),
  -- A: pencere disi chess_com satiri (korunmali)
  ('77777777-7777-4777-8777-777777777777', '2026-11-20', 'satranc_oyun', 'chess_com', 4),
  -- A: baska kaynak, ayni metrik adi (korunmali)
  ('77777777-7777-4777-8777-777777777777', '2026-12-11', 'satranc_oyun', 'health_connect', 5),
  -- A: baska metrik, ayni kaynak (korunmali; chess_com listesinde degil)
  ('77777777-7777-4777-8777-777777777777', '2026-12-11', 'adim', 'chess_com', 6),
  -- B: ayni pencere ve kaynak (korunmali)
  ('88888888-8888-4888-8888-888888888888', '2026-12-11', 'satranc_oyun', 'chess_com', 7);

set local role service_role;

select is(
  checkpaper.metrik_esitle(
    '77777777-7777-4777-8777-777777777777', 'chess_com', array['satranc_oyun'],
    date '2026-12-10', date '2026-12-14',
    '[{"tarih":"2026-12-12","metrik":"satranc_oyun","deger":3},
      {"tarih":"2026-12-13","metrik":"satranc_oyun","deger":1}]'::jsonb
  ),
  2,
  'metrik_esitle: iki yeni satir yazar ve 2 doner'
);

select is(
  (select array_agg(tarih::text || '=' || deger::text order by tarih)
     from checkpaper.daily_metrics
    where user_id = '77777777-7777-4777-8777-777777777777'
      and kaynak = 'chess_com' and metrik = 'satranc_oyun'),
  array['2026-11-20=4', '2026-12-12=3', '2026-12-13=1'],
  'metrik_esitle: pencerede gelmeyen satir silinir, pencere disi satir korunur'
);

select is(
  (select deger from checkpaper.daily_metrics
    where user_id = '77777777-7777-4777-8777-777777777777'
      and kaynak = 'health_connect' and metrik = 'satranc_oyun'),
  5::numeric,
  'metrik_esitle: baska kaynagin ayni adli metrigine dokunmaz'
);
select is(
  (select deger from checkpaper.daily_metrics
    where user_id = '77777777-7777-4777-8777-777777777777'
      and kaynak = 'chess_com' and metrik = 'adim'),
  6::numeric,
  'metrik_esitle: metrik listesinde olmayan metrige dokunmaz'
);
select is(
  (select deger from checkpaper.daily_metrics
    where user_id = '88888888-8888-4888-8888-888888888888' and metrik = 'satranc_oyun'),
  7::numeric,
  'metrik_esitle: baska kullanicinin satirina dokunmaz'
);

select is(
  checkpaper.metrik_esitle(
    '77777777-7777-4777-8777-777777777777', 'chess_com', array['satranc_oyun'],
    date '2026-12-10', date '2026-12-14',
    '[{"tarih":"2026-12-12","metrik":"satranc_oyun","deger":3},
      {"tarih":"2026-12-13","metrik":"satranc_oyun","deger":1}]'::jsonb
  ),
  0,
  'metrik_esitle: ayni veriyle tekrar cagrilinca hicbir satir degismez (idempotent)'
);

select is(
  checkpaper.metrik_esitle(
    '77777777-7777-4777-8777-777777777777', 'chess_com', array['satranc_oyun'],
    date '2026-12-10', date '2026-12-14',
    '[{"tarih":"2026-12-12","metrik":"satranc_oyun","deger":4},
      {"tarih":"2026-12-13","metrik":"satranc_oyun","deger":1}]'::jsonb
  ),
  1,
  'metrik_esitle: yalnizca degisen satiri gunceller'
);

-- p_eksikleri_sil = false: eksik satir korunur
select lives_ok(
  $$select checkpaper.metrik_esitle(
      '77777777-7777-4777-8777-777777777777', 'chess_com', array['satranc_oyun'],
      date '2026-12-10', date '2026-12-14', '[]'::jsonb, false)$$,
  'metrik_esitle: eksikleri_sil = false ile bos liste hatasiz calisir'
);
select is(
  (select count(*) from checkpaper.daily_metrics
    where user_id = '77777777-7777-4777-8777-777777777777'
      and kaynak = 'chess_com' and metrik = 'satranc_oyun' and tarih between '2026-12-10' and '2026-12-14'),
  2::bigint,
  'metrik_esitle: eksikleri_sil = false pencere ici satirlari silmez'
);

-- Bos liste + silme: pencere ici tum satirlar silinir
select lives_ok(
  $$select checkpaper.metrik_esitle(
      '77777777-7777-4777-8777-777777777777', 'chess_com', array['satranc_oyun'],
      date '2026-12-10', date '2026-12-14', '[]'::jsonb)$$,
  'metrik_esitle: bos liste ve silme hatasiz calisir'
);
select is(
  (select count(*) from checkpaper.daily_metrics
    where user_id = '77777777-7777-4777-8777-777777777777'
      and kaynak = 'chess_com' and metrik = 'satranc_oyun' and tarih between '2026-12-10' and '2026-12-14'),
  0::bigint,
  'metrik_esitle: bos liste pencere ici satirlari temizler'
);

-- Hevy: tur metrikleri ve ayni anahtarin tekrarinda en buyuk deger
select is(
  checkpaper.metrik_esitle(
    '77777777-7777-4777-8777-777777777777', 'hevy',
    array['antrenman_sayisi', 'antrenman_push', 'antrenman_pull', 'antrenman_bacak'],
    date '2026-12-10', date '2026-12-14',
    '[{"tarih":"2026-12-13","metrik":"antrenman_sayisi","deger":1},
      {"tarih":"2026-12-13","metrik":"antrenman_sayisi","deger":2},
      {"tarih":"2026-12-13","metrik":"antrenman_push","deger":1}]'::jsonb
  ),
  2,
  'metrik_esitle: hevy tur metriklerini yazar, tekrarlanan anahtari birlestirir'
);
select is(
  (select deger from checkpaper.daily_metrics
    where user_id = '77777777-7777-4777-8777-777777777777'
      and kaynak = 'hevy' and metrik = 'antrenman_sayisi' and tarih = '2026-12-13'),
  2::numeric,
  'metrik_esitle: ayni (tarih, metrik) tekrarinda en buyuk deger alinir (cift sayim yok)'
);

-- ----------------------------------------------------------------------------
--  4. metrik_esitle: gecersiz girdiler
-- ----------------------------------------------------------------------------
select throws_ok(
  $$select checkpaper.metrik_esitle('77777777-7777-4777-8777-777777777777', 'health_connect',
      array['adim'], date '2026-12-10', date '2026-12-14', '[]'::jsonb)$$,
  '23514', null, 'metrik_esitle: izinli olmayan kaynak (health_connect) reddedilir'
);
select throws_ok(
  $$select checkpaper.metrik_esitle('77777777-7777-4777-8777-777777777777', 'hevy',
      array['adim'], date '2026-12-10', date '2026-12-14', '[]'::jsonb)$$,
  '23514', null, 'metrik_esitle: kaynak icin izinli olmayan metrik reddedilir'
);
select throws_ok(
  $$select checkpaper.metrik_esitle('77777777-7777-4777-8777-777777777777', 'chess_com',
      array[]::text[], date '2026-12-10', date '2026-12-14', '[]'::jsonb)$$,
  '23514', null, 'metrik_esitle: bos metrik listesi reddedilir'
);
select throws_ok(
  $$select checkpaper.metrik_esitle('77777777-7777-4777-8777-777777777777', 'chess_com',
      array['satranc_oyun'], date '2026-12-14', date '2026-12-10', '[]'::jsonb)$$,
  '23514', null, 'metrik_esitle: ters pencere reddedilir'
);
select throws_ok(
  $$select checkpaper.metrik_esitle('77777777-7777-4777-8777-777777777777', 'chess_com',
      array['satranc_oyun'], date '2026-10-01', date '2026-12-14', '[]'::jsonb)$$,
  '23514', null, 'metrik_esitle: 35 gunden genis pencere reddedilir'
);
select throws_ok(
  $$select checkpaper.metrik_esitle('77777777-7777-4777-8777-777777777777', 'chess_com',
      array['satranc_oyun'], date '2026-12-10', date '2026-12-14', '{"a":1}'::jsonb)$$,
  '23514', null, 'metrik_esitle: dizi olmayan p_satirlar reddedilir'
);
select throws_ok(
  $$select checkpaper.metrik_esitle('77777777-7777-4777-8777-777777777777', 'chess_com',
      array['satranc_oyun'], date '2026-12-10', date '2026-12-14',
      '[{"tarih":"2026-12-20","metrik":"satranc_oyun","deger":1}]'::jsonb)$$,
  '23514', null, 'metrik_esitle: pencere disi satir reddedilir'
);
select throws_ok(
  $$select checkpaper.metrik_esitle('77777777-7777-4777-8777-777777777777', 'chess_com',
      array['satranc_oyun'], date '2026-12-10', date '2026-12-14',
      '[{"tarih":"2026-12-12","metrik":"satranc_oyun","deger":-1}]'::jsonb)$$,
  '23514', null, 'metrik_esitle: negatif deger reddedilir'
);
select throws_ok(
  $$select checkpaper.metrik_esitle('77777777-7777-4777-8777-777777777777', 'chess_com',
      array['satranc_oyun'], date '2026-12-10', date '2026-12-14',
      '[{"tarih":"2026-12-12","metrik":"satranc_oyun"}]'::jsonb)$$,
  '23514', null, 'metrik_esitle: eksik alanli satir reddedilir'
);
select throws_ok(
  $$select checkpaper.metrik_esitle('99999999-9999-4999-8999-999999999999', 'chess_com',
      array['satranc_oyun'], date '2026-12-10', date '2026-12-14',
      '[{"tarih":"2026-12-12","metrik":"satranc_oyun","deger":1}]'::jsonb)$$,
  '23503', null, 'metrik_esitle: olmayan kullaniciya satir yazilamaz'
);

reset role;

-- ----------------------------------------------------------------------------
--  5. cekici_tetikle ve cron isi
-- ----------------------------------------------------------------------------
select ok(
  not has_function_privilege('anon', 'checkpaper.cekici_tetikle()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'checkpaper.cekici_tetikle()', 'EXECUTE')
  and not has_function_privilege('service_role', 'checkpaper.cekici_tetikle()', 'EXECUTE'),
  'cekici_tetikle: istemci rolleri ve service_role calistiramaz (yalniz cron isi)'
);

-- Vault gizlileri yokken (ya da uzantilar kullanilamazken) hicbir istek atmadan null doner.
select ok(
  (select checkpaper.cekici_tetikle() is null),
  'cekici_tetikle: Vault gizlileri yokken istek atmaz ve null doner'
);

select ok(
  position('x-checkpaper-cron' in (select prosrc from pg_proc where oid = 'checkpaper.cekici_tetikle()'::regprocedure)) > 0
  and (select prosrc from pg_proc where oid = 'checkpaper.cekici_tetikle()'::regprocedure) !~ 'https://[a-z0-9]'
  and (select prosrc from pg_proc where oid = 'checkpaper.cekici_tetikle()'::regprocedure) !~ 'ck_[0-9a-f]{8}',
  'cekici_tetikle: govdede sabit adres veya anahtar yok; gizli Vault''tan okunur'
);

-- cron.job tablosuna baslik/parse asamasinda dokunulmasin diye kontroller plpgsql icinde, kosullu yapilir
-- (pg_cron yerelde yoksa 'yok' isaretlenir ve asagidaki dogrulamalar gecer).
do $$
declare
  v_tek_is boolean;
  v_komut_temiz boolean;
  v_tekrar_tek boolean;
begin
  if to_regnamespace('cron') is null then
    perform set_config('test.m3_cron', 'yok', true);
    return;
  end if;

  select count(*) = 1
         and bool_and(schedule = '*/15 * * * *')
         and bool_and(command = 'select checkpaper.cekici_tetikle()')
    into v_tek_is
    from cron.job
   where jobname = 'checkpaper_cekici_15dk';

  select count(*) = 0
    into v_komut_temiz
    from cron.job
   where jobname = 'checkpaper_cekici_15dk'
     and (command ~* 'https?://' or command ~* 'x-checkpaper-cron' or command ~* 'secret');

  -- Migration'daki kurulumun aynisini yeniden calistirmak isi cogaltmamali (ayni adla guncellenir).
  perform cron.schedule('checkpaper_cekici_15dk', '*/15 * * * *', 'select checkpaper.cekici_tetikle()');
  select count(*) = 1 into v_tekrar_tek from cron.job where jobname = 'checkpaper_cekici_15dk';

  perform set_config('test.m3_cron', 'var', true);
  perform set_config('test.m3_cron_tek_is', v_tek_is::text, true);
  perform set_config('test.m3_cron_komut_temiz', v_komut_temiz::text, true);
  perform set_config('test.m3_cron_tekrar_tek', v_tekrar_tek::text, true);
end;
$$;

select ok(
  current_setting('test.m3_cron') = 'yok' or current_setting('test.m3_cron_tek_is') = 'true',
  'cron: checkpaper_cekici_15dk 15 dakikada bir cekici_tetikle cagirir (pg_cron yoksa atlanir)'
);
select ok(
  current_setting('test.m3_cron') = 'yok' or current_setting('test.m3_cron_tekrar_tek') = 'true',
  'cron: isi yeniden kurmak cogaltmaz (idempotent)'
);
select ok(
  current_setting('test.m3_cron') = 'yok' or current_setting('test.m3_cron_komut_temiz') = 'true',
  'cron: is komutuna adres veya gizli gomulmemistir'
);

select * from finish();
rollback;
