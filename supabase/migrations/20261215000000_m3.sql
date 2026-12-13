-- ============================================================================
--  CHECKPAPER — M3 semasi: Chess.com / Hevy cekici (pg_cron + pg_net + Vault)
--
--  Icerik:
--   - ayarlar: chess_com_kullanici, hevy_etkin
--   - checkpaper.metrik_esitle: cekicinin daily_metrics'e atomik upsert + eskiyen satir temizligi yaptigi
--     tek yazma yolu (yalnizca service_role; kaynak ve metrik beyaz listeli)
--   - checkpaper.cekici_tetikle + 'checkpaper_cekici_15dk' cron isi: url ve gizli anahtar Supabase
--     Vault'tan okunur, bu dosyaya HICBIR sir yazilmaz
--
--  Yalnizca checkpaper semasina ve checkpaper_cekici_15dk cron isine dokunulur. pg_cron, pg_net ve
--  Vault uzantilari yoksa (ya da yerel ortamda kullanilamiyorsa) migration kirilmaz: cron kurulumu
--  atlanir ve NOTICE yazilir.
-- ============================================================================

-- ----------------------------------------------------------------------------
--  1. Ayarlar: entegrasyon alanlari
-- ----------------------------------------------------------------------------

alter table checkpaper.ayarlar
  add column chess_com_kullanici text
    constraint ayarlar_chess_com_kullanici_chk
    check (chess_com_kullanici is null or chess_com_kullanici ~ '^[A-Za-z0-9_-]{3,25}$'),
  -- Yalnizca niyet bayragi: Hevy verisi ayrica sunucuda HEVY_API_KEY ve HEVY_USER_ID tanimliysa ve
  -- yalniz o kullanici icin cekilir (paylasilan projede baska hesap bunu acsa bile veri gelmez).
  add column hevy_etkin boolean not null default false;

-- ----------------------------------------------------------------------------
--  2. Cekicinin tek yazma yolu: daily_metrics esitleme
-- ----------------------------------------------------------------------------

create function checkpaper.metrik_esitle(
  p_user_id uuid,
  p_kaynak text,
  p_metrikler text[],
  p_bas date,
  p_bit date,
  p_satirlar jsonb,
  p_eksikleri_sil boolean default true
) returns integer
  language plpgsql
  security invoker
  set search_path = ''
as $$
declare
  v_izinli text[];
  v_sayi integer;
begin
  if p_kaynak = 'hevy' then
    v_izinli := array['antrenman_sayisi', 'antrenman_push', 'antrenman_pull', 'antrenman_bacak'];
  elsif p_kaynak = 'chess_com' then
    v_izinli := array['satranc_oyun'];
  else
    raise exception 'Bu kaynak icin esitleme yapilamaz: %', p_kaynak
      using errcode = 'check_violation';
  end if;

  if p_user_id is null or p_bas is null or p_bit is null or p_bas > p_bit
     or p_bit - p_bas > 34 then
    raise exception 'Gecersiz esitleme penceresi'
      using errcode = 'check_violation';
  end if;

  if p_metrikler is null or cardinality(p_metrikler) = 0 or not (p_metrikler <@ v_izinli) then
    raise exception 'Gecersiz metrik listesi'
      using errcode = 'check_violation';
  end if;

  if p_satirlar is null or jsonb_typeof(p_satirlar) <> 'array' then
    raise exception 'p_satirlar bir JSON dizisi olmali'
      using errcode = 'check_violation';
  end if;

  -- Her satir pencerede, metrik listesinde ve negatif olmayan degerli olmali; eksik alan kabul edilmez.
  if exists (
    select 1
      from jsonb_to_recordset(p_satirlar) as s(tarih date, metrik text, deger numeric)
     where s.tarih is null
        or s.metrik is null
        or s.deger is null
        or s.tarih < p_bas
        or s.tarih > p_bit
        or s.deger < 0
        or not (s.metrik = any(p_metrikler))
  ) then
    raise exception 'Satirlar pencere, metrik listesi veya deger kurallarina uymuyor'
      using errcode = 'check_violation';
  end if;

  -- Ayni (tarih, metrik) birden cok gelirse en buyuk deger alinir (cift sayim olmaz).
  insert into checkpaper.daily_metrics as dm (user_id, tarih, metrik, kaynak, deger, guncellendi)
  select p_user_id, y.tarih, y.metrik, p_kaynak, y.deger, now()
    from (
      select s.tarih, s.metrik, max(s.deger) as deger
        from jsonb_to_recordset(p_satirlar) as s(tarih date, metrik text, deger numeric)
       group by s.tarih, s.metrik
    ) as y
  on conflict (user_id, tarih, metrik, kaynak)
  do update set deger = excluded.deger, guncellendi = now()
   where dm.deger is distinct from excluded.deger;

  get diagnostics v_sayi = row_count;

  -- Pencerede artik gelmeyen satirlar (silinen antrenman vb.) temizlenir; yalnizca bu kaynak ve metrikler.
  if p_eksikleri_sil then
    delete from checkpaper.daily_metrics as dm
     where dm.user_id = p_user_id
       and dm.kaynak = p_kaynak
       and dm.metrik = any(p_metrikler)
       and dm.tarih between p_bas and p_bit
       and not exists (
         select 1
           from jsonb_to_recordset(p_satirlar) as s(tarih date, metrik text, deger numeric)
          where s.tarih = dm.tarih
            and s.metrik = dm.metrik
       );
  end if;

  return v_sayi;
end;
$$;

-- ----------------------------------------------------------------------------
--  3. Cron tetikleyicisi: url ve gizli anahtar Vault'tan okunur (SQL'e sir gomulmez)
--
--  Kurulum (kullanici yerelden, SQL editoru ile; degerler repoya girmez):
--    select vault.create_secret('https://<proje>.supabase.co/functions/v1/cekici', 'checkpaper_cekici_url');
--    select vault.create_secret('<CEKICI_CRON_SECRET ile ayni deger>', 'checkpaper_cekici_gizli');
-- ----------------------------------------------------------------------------

create function checkpaper.cekici_tetikle() returns bigint
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_url text;
  v_gizli text;
  v_istek_id bigint;
begin
  if to_regclass('vault.decrypted_secrets') is null or to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then
    raise notice 'checkpaper_cekici: Vault veya pg_net kullanilamiyor, atlandi';
    return null;
  end if;

  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1'
    into v_url using 'checkpaper_cekici_url';
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1'
    into v_gizli using 'checkpaper_cekici_gizli';

  if v_url is null or v_gizli is null or v_url !~ '^https://' then
    raise notice 'checkpaper_cekici: Vault gizlileri (checkpaper_cekici_url / checkpaper_cekici_gizli) eksik veya gecersiz, atlandi';
    return null;
  end if;

  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := $4)'
    into v_istek_id
    using v_url,
          '{}'::jsonb,
          jsonb_build_object('content-type', 'application/json', 'x-checkpaper-cron', v_gizli),
          30000;

  return v_istek_id;
end;
$$;

-- ----------------------------------------------------------------------------
--  4. Izinler (varsayilan olarak service_role'e acilan EXECUTE'lar burada daraltilir)
-- ----------------------------------------------------------------------------

revoke execute on function checkpaper.metrik_esitle(uuid, text, text[], date, date, jsonb, boolean)
  from public, anon, authenticated;
grant execute on function checkpaper.metrik_esitle(uuid, text, text[], date, date, jsonb, boolean)
  to service_role;

-- Yalniz cron isi (postgres) cagirir.
revoke execute on function checkpaper.cekici_tetikle() from public, anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
--  5. Cron isi: checkpaper_cekici_15dk (idempotent; uzantilar yoksa atlanir)
-- ----------------------------------------------------------------------------

do $cron$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'supabase_vault') then
    create extension if not exists supabase_vault;
  end if;

  if to_regnamespace('cron') is null then
    raise notice 'pg_cron kullanilamiyor: checkpaper_cekici_15dk kurulumu atlandi';
    return;
  end if;

  if exists (select 1 from cron.job where jobname = 'checkpaper_cekici_15dk') then
    perform cron.unschedule('checkpaper_cekici_15dk');
  end if;

  perform cron.schedule(
    'checkpaper_cekici_15dk',
    '*/15 * * * *',
    'select checkpaper.cekici_tetikle()'
  );
end;
$cron$;

notify pgrst, 'reload schema';
