-- ============================================================================
--  M7: Lively arkaplanindan tikla-tik
--
--   - Yeni kapsam 'isaret_yazma': yalnizca manuel isaret (manual_marks) yazar/siler; hedef, oturum
--     ya da metrik yazamaz. Yeni Lively anahtarlari 'okuma' + 'isaret_yazma' ile uretilir.
--     Eski Lively anahtarlarina sessizce yetki eklenmez: kullanici panelden yeni anahtar olusturur.
--   - android_isaret_yaz artik Lively anahtarini da kabul eder (adi geriye uyum icin korundu).
--     Kurallar ayni: yalnizca anahtar sahibinin bitmemis hedefleri, bugun-7..bugun+1, en fazla 20.
--   - Cagri `arkaplan` Edge Function'indan (service_role) yapilir.
-- ============================================================================

alter table checkpaper.devices drop constraint devices_kapsam_check;
alter table checkpaper.devices
  add constraint devices_kapsam_check
  check (kapsam <@ '{okuma,oturum_yazma,metrik_yazma,isaret_yazma}'::text[]);

-- ----------------------------------------------------------------------------
--  1. cihaz_olustur: Lively anahtari isaret_yazma kapsamini da tasir
--     (M5'teki tanimin birebir kopyasi; tek fark lively kapsam dizisidir)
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
    v_kapsam := array['okuma', 'isaret_yazma']::text[];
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
--  2. android_isaret_yaz: Lively ('isaret_yazma') anahtarini da kabul eder
--     (M7'deki tanimin birebir kopyasi; tek fark cihaz kosuludur)
-- ----------------------------------------------------------------------------

create or replace function checkpaper.android_isaret_yaz(
  p_anahtar text,
  p_isaretler jsonb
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
  v_silinen integer;
  v_yazilan integer;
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
     and d.iptal_edildi is null
     and (
       (d.tur = 'android' and 'metrik_yazma' = any(d.kapsam))
       or (d.tur = 'lively' and 'isaret_yazma' = any(d.kapsam))
     );

  if v_cihaz_id is null then
    return null;
  end if;

  if p_isaretler is null or jsonb_typeof(p_isaretler) <> 'array' then
    raise exception 'p_isaretler bir JSON dizisi olmali'
      using errcode = 'check_violation';
  end if;

  if jsonb_array_length(p_isaretler) > 20 then
    raise exception 'Bir istekte en fazla 20 isaret gonderilebilir'
      using errcode = 'check_violation';
  end if;

  if exists (
    select 1
      from jsonb_to_recordset(p_isaretler) as s(goal_id uuid, tarih date, deger numeric, "not" text)
     where s.goal_id is null
        or s.tarih is null
        or s.tarih < v_bugun - 7
        or s.tarih > v_bugun + 1
        or (s.deger is not null and (s.deger < 0 or s.deger > 1000000))
        or char_length(coalesce(s."not", '')) > 200
  ) then
    raise exception 'Isaret satirlari pencere veya deger kurallarina uymuyor'
      using errcode = 'check_violation';
  end if;

  -- Hedef bu kullanicinin olmali ve o tarihte bitmemis olmali (baskasinin hedefi sessizce atlanmaz: hata).
  if exists (
    select 1
      from jsonb_to_recordset(p_isaretler) as s(goal_id uuid, tarih date)
     where not exists (
       select 1
         from checkpaper.goals as g
        where g.id = s.goal_id
          and g.user_id = v_user_id
          and (g.bitis_tarihi is null or s.tarih <= g.bitis_tarihi)
     )
  ) then
    raise exception 'Isaret bilinmeyen ya da bitmis bir hedefe ait'
      using errcode = 'foreign_key_violation';
  end if;

  delete from checkpaper.manual_marks as m
   using (
     select distinct s.goal_id, s.tarih
       from jsonb_to_recordset(p_isaretler) as s(goal_id uuid, tarih date, deger numeric)
      where s.deger is null
   ) as y
   where m.user_id = v_user_id
     and m.goal_id = y.goal_id
     and m.tarih = y.tarih;
  get diagnostics v_silinen = row_count;

  insert into checkpaper.manual_marks as mm (user_id, goal_id, tarih, deger, "not")
  select v_user_id, y.goal_id, y.tarih, y.deger, coalesce(y."not", '')
    from (
      select distinct on (s.goal_id, s.tarih) s.goal_id, s.tarih, s.deger, s."not"
        from jsonb_to_recordset(p_isaretler) as s(goal_id uuid, tarih date, deger numeric, "not" text)
       where s.deger is not null
       order by s.goal_id, s.tarih
   ) as y
  on conflict (goal_id, tarih)
  do update set deger = excluded.deger, "not" = excluded."not"
   where mm.user_id = v_user_id;
  get diagnostics v_yazilan = row_count;

  update checkpaper.devices
     set son_gorulme = now()
   where id = v_cihaz_id;

  return v_silinen + v_yazilan;
end;
$$;

revoke execute on function checkpaper.cihaz_olustur(text, text) from public, anon;
grant execute on function checkpaper.cihaz_olustur(text, text) to authenticated;
revoke execute on function checkpaper.android_isaret_yaz(text, jsonb) from public, anon, authenticated;
grant execute on function checkpaper.android_isaret_yaz(text, jsonb) to service_role;

notify pgrst, 'reload schema';
