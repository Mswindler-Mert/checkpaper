-- ============================================================================
--  Dersler: sınav/teslim tarihi olan dersler ve konuları (kalan saat hesabı için).
--  Hedeflerden ve görevlerden ayrıdır; zinciri, halkaları ve kalkanı etkilemez.
--  Bu migration, Dersler ekranını içeren panel sürümünden ÖNCE uygulanmalıdır.
-- ============================================================================

alter table checkpaper.ayarlar
  add column ders_kapasite_dk integer not null default 360
    check (ders_kapasite_dk between 30 and 960);

create table checkpaper.dersler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kod text not null
    check (kod ~ '^[a-z0-9-]{1,24}$'),
  ad text not null
    check (char_length(btrim(ad)) between 1 and 60 and char_length(ad) <= 60),
  tur text not null default 'sinav'
    check (tur in ('sinav', 'teslim')),
  tarih timestamptz,
  kapsam_belli boolean not null default true,
  olusturuldu timestamptz not null default now(),
  guncellendi timestamptz not null default now(),
  unique (user_id, kod),
  unique (id, user_id)
);

create trigger dersler_guncellendi
  before update on checkpaper.dersler
  for each row execute function checkpaper.guncellendi_yenile();

revoke all on table checkpaper.dersler from public, anon, authenticated;
grant select, insert, update, delete on table checkpaper.dersler to authenticated;
grant all on table checkpaper.dersler to service_role;

alter table checkpaper.dersler enable row level security;

create policy "dersler_select_sahip" on checkpaper.dersler
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "dersler_insert_sahip" on checkpaper.dersler
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "dersler_update_sahip" on checkpaper.dersler
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "dersler_delete_sahip" on checkpaper.dersler
  for delete to authenticated
  using ((select auth.uid()) = user_id);

create table checkpaper.ders_konulari (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ders_id uuid not null,
  kod text not null
    check (kod ~ '^[a-z0-9-]{1,24}$'),
  ad text not null
    check (char_length(btrim(ad)) between 1 and 120 and char_length(ad) <= 120),
  sira integer not null default 0
    check (sira between 0 and 10000),
  tahmini_dk integer
    check (tahmini_dk is null or tahmini_dk between 1 and 6000),
  durum text not null default 'baslamadi'
    check (durum in ('baslamadi', 'anlatildi', 'bitti')),
  zayif boolean not null default false,
  olusturuldu timestamptz not null default now(),
  guncellendi timestamptz not null default now(),
  unique (ders_id, kod),
  -- Bileşik anahtar başkasının dersine konu bağlanmasını şema düzeyinde engeller.
  foreign key (ders_id, user_id)
    references checkpaper.dersler (id, user_id) on delete cascade
);

create index ders_konulari_user_ders_idx
  on checkpaper.ders_konulari (user_id, ders_id, sira);

create trigger ders_konulari_guncellendi
  before update on checkpaper.ders_konulari
  for each row execute function checkpaper.guncellendi_yenile();

revoke all on table checkpaper.ders_konulari from public, anon, authenticated;
grant select, insert, update, delete on table checkpaper.ders_konulari to authenticated;
grant all on table checkpaper.ders_konulari to service_role;

alter table checkpaper.ders_konulari enable row level security;

create policy "ders_konulari_select_sahip" on checkpaper.ders_konulari
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "ders_konulari_insert_sahip" on checkpaper.ders_konulari
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "ders_konulari_update_sahip" on checkpaper.ders_konulari
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "ders_konulari_delete_sahip" on checkpaper.ders_konulari
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
--  cihaz_okuma_verisi: `dersler` (konularıyla) ve `ders_kapasite_dk` eklenir
--  (20261228000000_gorev_tekrar.sql kopyası; tek fark en sondaki iki alandır).
--  Eski arkaplan paketi ve Android bilmedikleri üst alanları yok sayar.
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
    ), '[]'::jsonb),
    'ders_kapasite_dk', (
      select a.ders_kapasite_dk
      from checkpaper.ayarlar as a
      where a.user_id = v_user_id
    ),
    'dersler', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', d.id,
          'kod', d.kod,
          'ad', d.ad,
          'tur', d.tur,
          'tarih', d.tarih,
          'kapsam_belli', d.kapsam_belli,
          'konular', coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'id', k.id,
                'kod', k.kod,
                'ad', k.ad,
                'sira', k.sira,
                'tahmini_dk', k.tahmini_dk,
                'durum', k.durum,
                'zayif', k.zayif
              )
              order by k.sira, k.kod
            )
            from checkpaper.ders_konulari as k
            where k.ders_id = d.id
              and k.user_id = v_user_id
          ), '[]'::jsonb)
        )
        order by d.tarih nulls last, d.kod
      )
      from checkpaper.dersler as d
      where d.user_id = v_user_id
    ), '[]'::jsonb)
  );
end;
$$;

revoke execute on function checkpaper.cihaz_okuma_verisi(text) from public, anon, authenticated;
grant execute on function checkpaper.cihaz_okuma_verisi(text) to service_role;

notify pgrst, 'reload schema';
