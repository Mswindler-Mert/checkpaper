-- ============================================================================
--  M7: Android yardimcidan manuel tik (manual_marks)
--
--   - android_isaret_yaz: cihaz anahtariyla (android, 'metrik_yazma' kapsami) manuel isaret yazar/siler.
--     Manuel isaret de bir gunluk deger kaynagidir; mevcut telefon anahtarlari yeniden eslestirme
--     gerekmeden kullanabilsin diye ayri bir kapsam acilmadi.
--   - Yalnizca anahtarin sahibinin, bitmemis hedeflerine yazilir (bilesik yabanci anahtar + kontrol).
--   - Tarih penceresi: bugun-7 .. bugun+1 (Europe/Istanbul). deger null ise o gunun isareti silinir.
--   - Yalnizca service_role (Edge Function `cihaz`) cagirabilir.
-- ============================================================================

create function checkpaper.android_isaret_yaz(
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
     and d.tur = 'android'
     and d.iptal_edildi is null
     and 'metrik_yazma' = any(d.kapsam);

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

revoke execute on function checkpaper.android_isaret_yaz(text, jsonb) from public, anon, authenticated;
grant execute on function checkpaper.android_isaret_yaz(text, jsonb) to service_role;

notify pgrst, 'reload schema';
