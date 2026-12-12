-- ============================================================================
--  CHECKPAPER — M1 semasi, tutarlilik kisitlari ve RPC'ler
--
--  Icerik:
--   - goals.aktif yerine gecmisi bozmayan goals.bitis_tarihi date (K4)
--   - Artimli senkron hazirligi icin guncellendi sutunlari ve tetikleyicisi (A8)
--   - Gecmisi koruyan sutun duzeyinde UPDATE ve cihaz DELETE kisitlari (K5, A5, A6)
--   - ayarlar saat kisitlari (K15) ve goal_versions esik/aktif_gunler tetikleyicisi
--   - Atomik hedef_olustur, cihaz_olustur ve sizinti korumali cihaz_okuma_verisi RPC'leri
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

-- ----------------------------------------------------------------------------
--  1. Sema degisiklikleri: bitis_tarihi ve guncellendi zaman damgalari
-- ----------------------------------------------------------------------------

alter table checkpaper.goals
  drop column aktif,
  add column bitis_tarihi date,
  add column guncellendi timestamptz not null default now();

alter table checkpaper.goal_versions
  add column guncellendi timestamptz not null default now();

alter table checkpaper.sessions
  add column guncellendi timestamptz not null default now();

alter table checkpaper.manual_marks
  add column guncellendi timestamptz not null default now();

create function checkpaper.guncellendi_yenile() returns trigger
  language plpgsql
  security invoker
  set search_path = ''
as $$
begin
  new.guncellendi := now();
  return new;
end;
$$;

create trigger ayarlar_guncellendi_yenile
  before update on checkpaper.ayarlar
  for each row execute function checkpaper.guncellendi_yenile();

create trigger goals_guncellendi_yenile
  before update on checkpaper.goals
  for each row execute function checkpaper.guncellendi_yenile();

create trigger goal_versions_guncellendi_yenile
  before update on checkpaper.goal_versions
  for each row execute function checkpaper.guncellendi_yenile();

create trigger sessions_guncellendi_yenile
  before update on checkpaper.sessions
  for each row execute function checkpaper.guncellendi_yenile();

create trigger daily_metrics_guncellendi_yenile
  before update on checkpaper.daily_metrics
  for each row execute function checkpaper.guncellendi_yenile();

create trigger manual_marks_guncellendi_yenile
  before update on checkpaper.manual_marks
  for each row execute function checkpaper.guncellendi_yenile();

-- ----------------------------------------------------------------------------
--  2. Gecmisi koruyan izinler (K5, A5, A6)
-- ----------------------------------------------------------------------------

-- goals kimlik alanlari (metrik, periyot, yon, user_id) olusturulduktan sonra kilitlidir.
revoke update on checkpaper.goals from authenticated;
grant update (baslik, sira, arkaplanda_goster, bitis_tarihi) on checkpaper.goals to authenticated;

-- Cihaz silme sessions gecmisini kaskadla silecegi icin istemci yalnizca iptal edebilir.
revoke delete on checkpaper.devices from authenticated;
drop policy if exists devices_silme on checkpaper.devices;

-- ----------------------------------------------------------------------------
--  3. Tutarlilik kisitlari ve tetikleyicileri (K15, T4, T5, T6)
-- ----------------------------------------------------------------------------

alter table checkpaper.ayarlar
  add constraint ayarlar_uyanik_farkli_chk check (uyanik_baslangic <> uyanik_bitis),
  add constraint ayarlar_gece_baslangici_chk check (gece_baslangici >= '12:00'::time);

create function checkpaper.goal_versions_dogrula() returns trigger
  language plpgsql
  security invoker
  set search_path = ''
as $$
declare
  v_yon text;
  v_tekil_gun_sayisi integer;
begin
  if coalesce(array_ndims(new.aktif_gunler), 0) <> 1 then
    raise exception 'aktif_gunler tek boyutlu bir dizi olmalidir'
      using errcode = 'check_violation';
  end if;

  select count(distinct g)
    into v_tekil_gun_sayisi
    from unnest(new.aktif_gunler) as g;

  if v_tekil_gun_sayisi <> cardinality(new.aktif_gunler) then
    raise exception 'aktif_gunler tekrar eden gun iceremez'
      using errcode = 'check_violation';
  end if;

  if new.bronz_esik is not null then
    select g.yon
      into v_yon
      from checkpaper.goals as g
     where g.id = new.goal_id
       and g.user_id = new.user_id;

    -- Hedef bulunamazsa yabanci anahtar kisiti (23503) devreye girer.
    if v_yon = 'en_az' and new.bronz_esik > new.tam_esik then
      raise exception 'en_az hedeflerde bronz_esik, tam_esik degerinden buyuk olamaz'
        using errcode = 'check_violation';
    elsif v_yon = 'en_cok' and new.bronz_esik < new.tam_esik then
      raise exception 'en_cok hedeflerde bronz_esik, tam_esik degerinden kucuk olamaz'
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

create trigger goal_versions_dogrula
  before insert or update on checkpaper.goal_versions
  for each row execute function checkpaper.goal_versions_dogrula();

-- ----------------------------------------------------------------------------
--  4. RPC: Atomik hedef + ilk surum olusturma
-- ----------------------------------------------------------------------------

create function checkpaper.hedef_olustur(
  p_baslik text,
  p_metrik text,
  p_periyot text,
  p_yon text,
  p_tam_esik numeric,
  p_bronz_esik numeric,
  p_aktif_gunler smallint[],
  p_gecerli_baslangic date,
  p_sira integer default 0,
  p_arkaplanda_goster boolean default true
) returns uuid
  language plpgsql
  security invoker
  set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_goal_id uuid;
begin
  if v_user_id is null then
    raise exception 'Oturum gerekli'
      using errcode = 'insufficient_privilege';
  end if;

  insert into checkpaper.goals (
    user_id,
    baslik,
    metrik,
    periyot,
    yon,
    sira,
    arkaplanda_goster
  )
  values (
    v_user_id,
    p_baslik,
    p_metrik,
    p_periyot,
    p_yon,
    coalesce(p_sira, 0),
    coalesce(p_arkaplanda_goster, true)
  )
  returning id into v_goal_id;

  insert into checkpaper.goal_versions (
    user_id,
    goal_id,
    gecerli_baslangic,
    tam_esik,
    bronz_esik,
    aktif_gunler
  )
  values (
    v_user_id,
    v_goal_id,
    p_gecerli_baslangic,
    p_tam_esik,
    p_bronz_esik,
    coalesce(p_aktif_gunler, '{1,2,3,4,5,6,7}'::smallint[])
  );

  return v_goal_id;
end;
$$;

-- ----------------------------------------------------------------------------
--  5. RPC: Cihaz ve tek seferlik cihaz anahtari uretimi
-- ----------------------------------------------------------------------------

create function checkpaper.cihaz_olustur(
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
    v_kapsam := array['oturum_yazma', 'metrik_yazma']::text[];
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
--  6. RPC: Edge Function icin tek adimda anahtar dogrulama + veri okuma (A4)
--     Yalnizca service_role cagirabilir; user_id disari cikmaz.
-- ----------------------------------------------------------------------------

create function checkpaper.cihaz_okuma_verisi(
  p_anahtar text
) returns jsonb
  language plpgsql
  security invoker
  set search_path = ''
as $$
declare
  v_onek text;
  v_beklenen_hash bytea;
  v_cihaz_id uuid;
  v_user_id uuid;
  v_son_gorulme timestamptz;
begin
  if p_anahtar is null or p_anahtar !~ '^ck_[0-9a-f]{8}_[0-9a-f]{64}$' then
    return null;
  end if;

  v_onek := substring(p_anahtar from 1 for 11);
  v_beklenen_hash := sha256(convert_to(p_anahtar, 'UTF8'));

  select d.id, d.user_id, d.son_gorulme
    into v_cihaz_id, v_user_id, v_son_gorulme
    from checkpaper.devices as d
   where d.anahtar_onek = v_onek
     and d.anahtar_hash = v_beklenen_hash
     and d.iptal_edildi is null
     and 'okuma' = any(d.kapsam);

  if v_cihaz_id is null then
    return null;
  end if;

  if v_son_gorulme is null or v_son_gorulme < now() - interval '15 minutes' then
    update checkpaper.devices
       set son_gorulme = now()
     where id = v_cihaz_id;
  end if;

  return jsonb_build_object(
    'ayarlar', (
      select jsonb_build_object(
        'gun_baslangici', to_char(a.gun_baslangici, 'HH24:MI'),
        'uyanik_baslangic', to_char(a.uyanik_baslangic, 'HH24:MI'),
        'uyanik_bitis', case
          when a.uyanik_bitis = '24:00:00'::time then '24:00'
          else to_char(a.uyanik_bitis, 'HH24:MI')
        end,
        'gece_baslangici', to_char(a.gece_baslangici, 'HH24:MI'),
        'saat_dilimi', a.saat_dilimi
      )
      from checkpaper.ayarlar as a
      where a.user_id = v_user_id
    ),
    'goals', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', g.id,
          'baslik', g.baslik,
          'metrik', g.metrik,
          'periyot', g.periyot,
          'yon', g.yon,
          'sira', g.sira,
          'arkaplanda_goster', g.arkaplanda_goster,
          'bitis_tarihi', g.bitis_tarihi
        )
        order by g.sira, g.id
      )
      from checkpaper.goals as g
      where g.user_id = v_user_id
    ), '[]'::jsonb),
    'goal_versions', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', gv.id,
          'goal_id', gv.goal_id,
          'gecerli_baslangic', gv.gecerli_baslangic,
          'tam_esik', gv.tam_esik,
          'bronz_esik', gv.bronz_esik,
          'aktif_gunler', gv.aktif_gunler
        )
        order by gv.gecerli_baslangic, gv.id
      )
      from checkpaper.goal_versions as gv
      where gv.user_id = v_user_id
    ), '[]'::jsonb),
    'manual_marks', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'goal_id', m.goal_id,
          'tarih', m.tarih,
          'deger', m.deger,
          'not', m."not"
        )
        order by m.tarih, m.id
      )
      from checkpaper.manual_marks as m
      where m.user_id = v_user_id
    ), '[]'::jsonb),
    'daily_metrics', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'tarih', dm.tarih,
          'metrik', dm.metrik,
          'kaynak', dm.kaynak,
          'deger', dm.deger
        )
        order by dm.tarih, dm.metrik, dm.kaynak
      )
      from checkpaper.daily_metrics as dm
      where dm.user_id = v_user_id
    ), '[]'::jsonb)
  );
end;
$$;

-- ----------------------------------------------------------------------------
--  7. Fonksiyon calistirma izinleri
-- ----------------------------------------------------------------------------

revoke execute on all functions in schema checkpaper from public, anon, authenticated;

grant execute on function checkpaper.hedef_olustur(
  text, text, text, text, numeric, numeric, smallint[], date, integer, boolean
) to authenticated;

grant execute on function checkpaper.cihaz_olustur(text, text) to authenticated;

grant execute on all functions in schema checkpaper to service_role;

notify pgrst, 'reload schema';
