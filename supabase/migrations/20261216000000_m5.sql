-- ============================================================================
--  CHECKPAPER — M5a semasi: Android yardimci yazma yollari
--
--  Icerik:
--   - cihaz_olustur: android cihaz anahtarina 'okuma' kapsami da eklenir (M5b %80 bildirimi hedef
--     okumasi icin; kapsam sonradan degistirilemedigi icin anahtar bir kez uretilir)
--   - android_oturum_yaz: cihaz anahtariyla (ck_...) sessions'a upsert; dogrulama + yazma tek SQL
--     fonksiyonunda, user_id TypeScript'e cikmaz (yalnizca service_role)
--   - android_metrik_yaz: cihaz anahtariyla daily_metrics'e (kaynak = health_connect; yalniz adim ve
--     uyku_dk) yazma; ayni gun icin greatest(eski, yeni) alinir (telefon + tablet cift sayim/ezme yok)
--   - Her ikisi de basarida devices.son_gorulme alanini gunceller
--
--  Yalnizca checkpaper semasina dokunulur. Edge Function (cihaz) service_role ile bu RPC'leri cagirir.
-- ============================================================================

-- ----------------------------------------------------------------------------
--  1. cihaz_olustur: android anahtari okuma kapsamini da tasir
--     (M1'deki tanimin birebir kopyasi; tek fark android kapsam dizisidir)
-- ----------------------------------------------------------------------------

create or replace function checkpaper.cihaz_olustur(
  p_ad text,
  p_tur text
) returns table (
  cihaz_id uuid,
  anahtar text
)
  language plpgsql
  security definer
  set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_kapsam text[];
  v_anahtarli boolean;
  v_aktif_sayisi integer;
  v_deneme integer := 0;
  v_onek text;
  v_tam_anahtar text;
  v_hash bytea;
  v_cihaz_id uuid;
begin
  if v_user_id is null then
    raise exception 'Oturum gerekli'
      using errcode = 'insufficient_privilege';
  end if;

  if p_tur = 'lively' then
    v_kapsam := array['okuma']::text[];
    v_anahtarli := true;
  elsif p_tur = 'android' then
    v_kapsam := array['okuma', 'oturum_yazma', 'metrik_yazma']::text[];
    v_anahtarli := true;
  elsif p_tur = 'heatmap' then
    v_kapsam := '{}'::text[];
    v_anahtarli := false;
  else
    raise exception 'Gecersiz cihaz turu: %', coalesce(p_tur, '<null>')
      using errcode = 'check_violation';
  end if;

  select count(*)
    into v_aktif_sayisi
    from checkpaper.devices as d
   where d.user_id = v_user_id
     and d.iptal_edildi is null;

  if v_aktif_sayisi >= 20 then
    raise exception 'Etkin cihaz sinirina (20) ulasildi'
      using errcode = 'check_violation';
  end if;

  if not v_anahtarli then
    insert into checkpaper.devices (user_id, ad, tur, kapsam, anahtar_onek, anahtar_hash)
    values (v_user_id, p_ad, p_tur, v_kapsam, null, null)
    returning id into v_cihaz_id;

    return query select v_cihaz_id, null::text;
    return;
  end if;

  loop
    v_deneme := v_deneme + 1;
    v_onek := 'ck_' || encode(extensions.gen_random_bytes(4), 'hex');
    v_tam_anahtar := v_onek || '_' || encode(extensions.gen_random_bytes(32), 'hex');
    v_hash := sha256(convert_to(v_tam_anahtar, 'UTF8'));

    begin
      insert into checkpaper.devices (user_id, ad, tur, kapsam, anahtar_onek, anahtar_hash)
      values (v_user_id, p_ad, p_tur, v_kapsam, v_onek, v_hash)
      returning id into v_cihaz_id;

      exit;
    exception
      when unique_violation then
        if v_deneme >= 5 then
          raise;
        end if;
    end;
  end loop;

  return query select v_cihaz_id, v_tam_anahtar;
end;
$$;

-- ----------------------------------------------------------------------------
--  2. android_oturum_yaz: uygulama oturumlari (UsageStats)
--
--  Donus: yazilan/guncellenen satir sayisi; anahtar gecersiz, iptal edilmis, android olmayan ya da
--  'oturum_yazma' kapsamsiz ise null (Edge Function bunu 401 yapar). Bozuk govde check_violation (23514).
--  Bos dizi gecerlidir: anahtari dogrular, son_gorulme'yi gunceller ve 0 doner.
--  Izin listesinde olmayan uygulama adi satiri reddetmez; yalnizca kategori kalir (uygulama = null).
-- ----------------------------------------------------------------------------

create function checkpaper.android_oturum_yaz(
  p_anahtar text,
  p_oturumlar jsonb
) returns integer
  language plpgsql
  security invoker
  set search_path = ''
as $$
declare
  v_onek text;
  v_hash bytea;
  v_cihaz_id uuid;
  v_user_id uuid;
  v_sayi integer;
begin
  if p_anahtar is null or p_anahtar !~ '^ck_[0-9a-f]{8}_[0-9a-f]{64}$' then
    return null;
  end if;

  v_onek := substring(p_anahtar from 1 for 11);
  v_hash := sha256(convert_to(p_anahtar, 'UTF8'));

  select d.id, d.user_id
    into v_cihaz_id, v_user_id
    from checkpaper.devices as d
   where d.anahtar_onek = v_onek
     and d.anahtar_hash = v_hash
     and d.tur = 'android'
     and d.iptal_edildi is null
     and 'oturum_yazma' = any(d.kapsam);

  if v_cihaz_id is null then
    return null;
  end if;

  if p_oturumlar is null or jsonb_typeof(p_oturumlar) <> 'array' then
    raise exception 'p_oturumlar bir JSON dizisi olmali'
      using errcode = 'check_violation';
  end if;

  if jsonb_array_length(p_oturumlar) > 200 then
    raise exception 'Bir istekte en fazla 200 oturum gonderilebilir'
      using errcode = 'check_violation';
  end if;

  if exists (
    select 1
      from jsonb_to_recordset(p_oturumlar)
             as s(id text, kategori text, uygulama text, baslangic timestamptz, bitis timestamptz)
     where s.id is null
        or s.kategori is null
        or s.baslangic is null
        or s.bitis is null
  ) then
    raise exception 'Oturum satirlarinda eksik alan var'
      using errcode = 'check_violation';
  end if;

  -- Ayni istekte tekrarlanan oturum kimligi tek satira iner (en gec bitis); aksi halde
  -- ON CONFLICT ayni satiri iki kez etkilemeye calisir. Biçim, kategori ve sure kisitlari tablodadir.
  insert into checkpaper.sessions as t (
    user_id, cihaz_id, kaynak_oturum_id, kategori, uygulama, baslangic, bitis
  )
  select v_user_id, v_cihaz_id, y.id, y.kategori,
         case
           when y.uygulama is not null
            and exists (select 1 from checkpaper.izinli_uygulamalar as iu where iu.uygulama = y.uygulama)
           then y.uygulama
           else null
         end,
         y.baslangic, y.bitis
    from (
      select distinct on (s.id) s.id, s.kategori, s.uygulama, s.baslangic, s.bitis
        from jsonb_to_recordset(p_oturumlar)
               as s(id text, kategori text, uygulama text, baslangic timestamptz, bitis timestamptz)
       order by s.id, s.bitis desc
    ) as y
  on conflict (cihaz_id, kaynak_oturum_id)
  do update set
    kategori = excluded.kategori,
    uygulama = excluded.uygulama,
    baslangic = excluded.baslangic,
    bitis = excluded.bitis
   where (t.kategori, t.uygulama, t.baslangic, t.bitis)
         is distinct from (excluded.kategori, excluded.uygulama, excluded.baslangic, excluded.bitis);

  get diagnostics v_sayi = row_count;

  update checkpaper.devices
     set son_gorulme = now()
   where id = v_cihaz_id;

  return v_sayi;
end;
$$;

-- ----------------------------------------------------------------------------
--  3. android_metrik_yaz: Health Connect gunluk toplamlari (adim, uyku_dk)
--
--  Donus: yazilan/artan satir sayisi; anahtar gecersiz/kapsamsiz ise null.
--  Ayni (tarih, metrik) icin greatest(eski, yeni): gun icinde toplamlar yalnizca artar; baska cihazdaki
--  dusuk bir okuma var olan degeri ezmez. Tarih penceresi: bugun-35 .. bugun+1 (Europe/Istanbul).
-- ----------------------------------------------------------------------------

create function checkpaper.android_metrik_yaz(
  p_anahtar text,
  p_satirlar jsonb
) returns integer
  language plpgsql
  security invoker
  set search_path = ''
as $$
declare
  v_onek text;
  v_hash bytea;
  v_cihaz_id uuid;
  v_user_id uuid;
  v_bugun date := (now() at time zone 'Europe/Istanbul')::date;
  v_sayi integer;
begin
  if p_anahtar is null or p_anahtar !~ '^ck_[0-9a-f]{8}_[0-9a-f]{64}$' then
    return null;
  end if;

  v_onek := substring(p_anahtar from 1 for 11);
  v_hash := sha256(convert_to(p_anahtar, 'UTF8'));

  select d.id, d.user_id
    into v_cihaz_id, v_user_id
    from checkpaper.devices as d
   where d.anahtar_onek = v_onek
     and d.anahtar_hash = v_hash
     and d.tur = 'android'
     and d.iptal_edildi is null
     and 'metrik_yazma' = any(d.kapsam);

  if v_cihaz_id is null then
    return null;
  end if;

  if p_satirlar is null or jsonb_typeof(p_satirlar) <> 'array' then
    raise exception 'p_satirlar bir JSON dizisi olmali'
      using errcode = 'check_violation';
  end if;

  if jsonb_array_length(p_satirlar) > 100 then
    raise exception 'Bir istekte en fazla 100 metrik satiri gonderilebilir'
      using errcode = 'check_violation';
  end if;

  if exists (
    select 1
      from jsonb_to_recordset(p_satirlar) as s(tarih date, metrik text, deger numeric)
     where s.tarih is null
        or s.metrik is null
        or s.deger is null
        or s.tarih < v_bugun - 35
        or s.tarih > v_bugun + 1
        or s.deger < 0
        or s.metrik not in ('adim', 'uyku_dk')
        or (s.metrik = 'adim' and s.deger > 200000)
        or (s.metrik = 'uyku_dk' and s.deger > 1440)
  ) then
    raise exception 'Metrik satirlari pencere, metrik listesi veya deger kurallarina uymuyor'
      using errcode = 'check_violation';
  end if;

  insert into checkpaper.daily_metrics as dm (user_id, tarih, metrik, kaynak, deger, guncellendi)
  select v_user_id, y.tarih, y.metrik, 'health_connect', y.deger, now()
    from (
      select s.tarih, s.metrik, max(s.deger) as deger
        from jsonb_to_recordset(p_satirlar) as s(tarih date, metrik text, deger numeric)
       group by s.tarih, s.metrik
    ) as y
  on conflict (user_id, tarih, metrik, kaynak)
  do update set deger = excluded.deger, guncellendi = now()
   where excluded.deger > dm.deger;

  get diagnostics v_sayi = row_count;

  update checkpaper.devices
     set son_gorulme = now()
   where id = v_cihaz_id;

  return v_sayi;
end;
$$;

-- ----------------------------------------------------------------------------
--  4. Izinler: yalnizca service_role (Edge Function)
-- ----------------------------------------------------------------------------

revoke execute on function checkpaper.android_oturum_yaz(text, jsonb) from public, anon, authenticated;
revoke execute on function checkpaper.android_metrik_yaz(text, jsonb) from public, anon, authenticated;

grant execute on function checkpaper.android_oturum_yaz(text, jsonb) to service_role;
grant execute on function checkpaper.android_metrik_yaz(text, jsonb) to service_role;

-- create or replace izinleri korur; yine de panelin cagirdigi RPC'nin acik oldugunu garantiye al.
grant execute on function checkpaper.cihaz_olustur(text, text) to authenticated;

notify pgrst, 'reload schema';
