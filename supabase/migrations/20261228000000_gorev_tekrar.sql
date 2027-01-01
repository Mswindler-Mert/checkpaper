-- ============================================================================
--  Görev tekrarı ve cihaz okuma verisine görevlerin eklenmesi.
--
--   - gorevler.tekrar: 'gunluk' | 'haftalik' | NULL (boş = tekrar yok).
--     Mevcut satırlar NULL kalır.
--   - checkpaper.gorev_tekrarla(): BEFORE UPDATE tetikleyicisi. Görev bitince
--     (yapildi NULL -> dolu) ve tekrar doluysa aynı işlemde bir sonraki kopyayı
--     ekler, biten satırda tekrar alanını NULL yapar (geri alıp yeniden
--     işaretlemek ikinci kopya üretmez).
--   - checkpaper.cihaz_okuma_verisi(): yanıt JSON'una gorevler dizisi eklenir
--     (aciklama gönderilmez; bitmemişler + son 8 günde bitenler).
-- ============================================================================

alter table checkpaper.gorevler
  add column tekrar text,
  add constraint gorevler_tekrar_deger_check
    check (tekrar is null or tekrar in ('gunluk', 'haftalik')),
  add constraint gorevler_tekrar_tarih_check
    check (tekrar is null or gun is not null or hafta is not null or son_tarih is not null),
  add constraint gorevler_tekrar_gunluk_hafta_check
    check (tekrar is distinct from 'gunluk' or hafta is null);

comment on column checkpaper.gorevler.tekrar is
  'Görev tekrarı: gunluk, haftalik veya NULL (tekrar yok). Biten satırda tetikleyici NULL yapar.';

-- ----------------------------------------------------------------------------
--  Tetikleyici işlevi: biten tekrarlayan görevin bir sonraki kopyasını açar
-- ----------------------------------------------------------------------------

create or replace function checkpaper.gorev_tekrarla()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_tz text := 'Europe/Istanbul';
  v_gun_baslangici time := '04:00'::time;
  v_bugun date;
  v_bu_hafta_pzt date;
  v_adim integer;
  v_ref date;
  v_k integer;
  v_oteleme integer;
begin
  if old.yapildi is not null or new.yapildi is null or new.tekrar is null then
    return new;
  end if;

  select a.saat_dilimi, a.gun_baslangici
    into v_tz, v_gun_baslangici
    from checkpaper.ayarlar as a
   where a.user_id = new.user_id;

  if not found then
    v_tz := 'Europe/Istanbul';
    v_gun_baslangici := '04:00'::time;
  end if;

  v_bugun := ((now() at time zone v_tz) - v_gun_baslangici::interval)::date;

  v_adim := case new.tekrar
    when 'gunluk' then 1
    when 'haftalik' then 7
    else null
  end;

  if new.gun is null and new.hafta is not null then
    v_bu_hafta_pzt := v_bugun - (extract(isodow from v_bugun)::integer - 1);
    v_k := greatest(1, ((v_bu_hafta_pzt - new.hafta) + v_adim - 1) / v_adim);
  else
    v_ref := coalesce(new.gun, (new.son_tarih at time zone v_tz)::date);
    v_k := greatest(1, ((v_bugun - v_ref) + v_adim) / v_adim);
  end if;

  v_oteleme := v_k * v_adim;

  insert into checkpaper.gorevler (
    user_id,
    baslik,
    is_adi,
    aciklama,
    gun,
    hafta,
    son_tarih,
    tahmini_dk,
    zorluk,
    tekrar,
    yapildi
  ) values (
    new.user_id,
    new.baslik,
    new.is_adi,
    new.aciklama,
    case when new.gun is not null then new.gun + v_oteleme else null end,
    case when new.hafta is not null then new.hafta + v_oteleme else null end,
    case when new.son_tarih is not null then
      ((new.son_tarih at time zone v_tz) + make_interval(days => v_oteleme)) at time zone v_tz
    else null end,
    new.tahmini_dk,
    new.zorluk,
    new.tekrar,
    null
  );

  new.tekrar := null;
  return new;
end;
$$;

revoke execute on function checkpaper.gorev_tekrarla() from public, anon, authenticated;

create trigger gorevler_tekrarla
  before update on checkpaper.gorevler
  for each row execute function checkpaper.gorev_tekrarla();

-- ----------------------------------------------------------------------------
--  cihaz_okuma_verisi (20261224000000_gece_tasmasi.sql kopyası + gorevler)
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
        'saat_dilimi', a.saat_dilimi,
        'gece_tasmasi_baslangic', a.gece_tasmasi_baslangic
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
    ), '[]'::jsonb),
    'gorevler', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', gr.id,
          'baslik', gr.baslik,
          'is_adi', gr.is_adi,
          'gun', gr.gun,
          'hafta', gr.hafta,
          'son_tarih', gr.son_tarih,
          'tahmini_dk', gr.tahmini_dk,
          'zorluk', gr.zorluk,
          'tekrar', gr.tekrar,
          'yapildi', gr.yapildi,
          'olusturuldu', gr.olusturuldu
        )
        order by gr.olusturuldu, gr.id
      )
      from checkpaper.gorevler as gr
      where gr.user_id = v_user_id
        and (gr.yapildi is null or gr.yapildi >= now() - interval '8 days')
    ), '[]'::jsonb)
  );
end;
$$;

revoke execute on function checkpaper.cihaz_okuma_verisi(text) from public, anon, authenticated;
grant execute on function checkpaper.cihaz_okuma_verisi(text) to service_role;

notify pgrst, 'reload schema';
