-- ============================================================================
--  CHECKPAPER — M2 semasi: Heatmap oturum senkronu, kisitlar ve okuma penceresi
--
--  Icerik:
--   - izinli_uygulamalar listesinin satranc ve ek sosyal alan adlariyla genisletilmesi (K2)
--   - sessions icin pozitif sure (bitis > baslangic), gelecek zaman siniri, iptal/kapsam
--     dogrulamasi ve yalnizca degisen satirda guncellendi yenilemesi (K3)
--   - sessions yazimlarinda devices.son_gorulme alaninin FOR EACH STATEMENT (1 dk esikli)
--     guncellenmesi (K3)
--   - cihaz_okuma_verisi RPC'sinin sinir tasan oturumlari kacirmayan (bitis > pencere_baslangic)
--     sessions okuma katmaniyla genisletilmesi (K6)
-- ============================================================================

-- ----------------------------------------------------------------------------
--  1. Izinli uygulamalar genisletmesi (K2 — packages/core/src/uygulamalar.ts ile birebir)
-- ----------------------------------------------------------------------------

insert into checkpaper.izinli_uygulamalar (uygulama) values
  ('chess-coach'),
  ('chess.com'),
  ('lichess.org'),
  ('instagram.com'),
  ('x.com'),
  ('tiktok.com'),
  ('youtube.com'),
  ('reddit.com'),
  ('twitch.tv')
on conflict (uygulama) do nothing;

-- ----------------------------------------------------------------------------
--  2. Oturum kisitlari, bitis dizini ve dogrulama / son_gorulme tetikleyicileri (K3, K6)
-- ----------------------------------------------------------------------------

alter table checkpaper.sessions
  add constraint sessions_sure_pozitif_chk check (bitis > baslangic);

create index sessions_user_bitis_idx on checkpaper.sessions (user_id, bitis);

-- M1'deki kosulsuz guncellendi tetikleyicisi yerine asagidaki degisim-duyarli tetikleyici kullanilir.
drop trigger if exists sessions_guncellendi_yenile on checkpaper.sessions;

create function checkpaper.sessions_dogrula() returns trigger
  language plpgsql
  security invoker
  set search_path = ''
as $$
declare
  v_tur text;
  v_kapsam text[];
  v_iptal timestamptz;
begin
  if new.bitis > now() + interval '15 minutes' then
    raise exception 'Oturum bitis zamani gelecekte olamaz'
      using errcode = 'check_violation';
  end if;

  -- Cihaz bu kullaniciya ait degilse yabanci anahtar kisiti (23503) devreye girer.
  select d.tur, d.kapsam, d.iptal_edildi
    into v_tur, v_kapsam, v_iptal
    from checkpaper.devices as d
   where d.id = new.cihaz_id
     and d.user_id = new.user_id;

  if found then
    if v_iptal is not null then
      raise exception 'Iptal edilmis cihaza oturum yazilamaz'
        using errcode = 'check_violation';
    end if;

    if v_tur <> 'heatmap' and not ('oturum_yazma' = any(v_kapsam)) then
      raise exception 'Bu cihaz turunun oturum yazma yetkisi yok'
        using errcode = 'check_violation';
    end if;
  end if;

  if tg_op = 'UPDATE' then
    if (
      new.user_id,
      new.cihaz_id,
      new.kaynak_oturum_id,
      new.kategori,
      new.uygulama,
      new.baslangic,
      new.bitis
    ) is distinct from (
      old.user_id,
      old.cihaz_id,
      old.kaynak_oturum_id,
      old.kategori,
      old.uygulama,
      old.baslangic,
      old.bitis
    ) then
      new.guncellendi := now();
    else
      new.guncellendi := old.guncellendi;
    end if;
  end if;

  return new;
end;
$$;

create trigger sessions_dogrula
  before insert or update on checkpaper.sessions
  for each row execute function checkpaper.sessions_dogrula();

-- Toplu upsert'te satir basina degil ifade basina tek UPDATE calisir (1 dk esikli).
create function checkpaper.sessions_cihaz_son_gorulme_guncelle() returns trigger
  language plpgsql
  security definer
  set search_path = ''
as $$
begin
  update checkpaper.devices as d
     set son_gorulme = now()
    from (select distinct cihaz_id, user_id from yeni_satirlar) as y
   where d.id = y.cihaz_id
     and d.user_id = y.user_id
     and d.iptal_edildi is null
     and (d.son_gorulme is null or d.son_gorulme < now() - interval '1 minute');
  return null;
end;
$$;

create trigger sessions_ekleme_son_gorulme
  after insert on checkpaper.sessions
  referencing new table as yeni_satirlar
  for each statement execute function checkpaper.sessions_cihaz_son_gorulme_guncelle();

create trigger sessions_guncelleme_son_gorulme
  after update on checkpaper.sessions
  referencing new table as yeni_satirlar
  for each statement execute function checkpaper.sessions_cihaz_son_gorulme_guncelle();

-- ----------------------------------------------------------------------------
--  3. RPC: Edge Function okuma verisine oturumlarin eklenmesi (K6: bitis > pencere_baslangic)
-- ----------------------------------------------------------------------------

create or replace function checkpaper.cihaz_okuma_verisi(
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
  v_pencere_baslangic timestamptz;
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

  -- En erken hedef surumunun 1 gun oncesi (veya en az son 30 gun); sinir tasan oturumlar bitis > ile yakalanir.
  select least(
    now() - interval '30 days',
    coalesce(
      (min(gv.gecerli_baslangic) - 1)::timestamp at time zone 'UTC',
      now() - interval '30 days'
    )
  )
    into v_pencere_baslangic
    from checkpaper.goal_versions as gv
   where gv.user_id = v_user_id;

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
    ), '[]'::jsonb),
    'sessions', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'kategori', s.kategori,
          'uygulama', s.uygulama,
          'baslangic', s.baslangic,
          'bitis', s.bitis
        )
        order by s.baslangic, s.id
      )
      from checkpaper.sessions as s
      where s.user_id = v_user_id
        and s.bitis > v_pencere_baslangic
    ), '[]'::jsonb)
  );
end;
$$;

-- ----------------------------------------------------------------------------
--  4. Fonksiyon calistirma izinleri
-- ----------------------------------------------------------------------------

revoke execute on function checkpaper.sessions_dogrula() from public, anon, authenticated;
revoke execute on function checkpaper.sessions_cihaz_son_gorulme_guncelle() from public, anon, authenticated;
revoke execute on function checkpaper.cihaz_okuma_verisi(text) from public, anon, authenticated;

grant execute on function checkpaper.sessions_dogrula() to service_role;
grant execute on function checkpaper.sessions_cihaz_son_gorulme_guncelle() to service_role;
grant execute on function checkpaper.cihaz_okuma_verisi(text) to service_role;

notify pgrst, 'reload schema';
