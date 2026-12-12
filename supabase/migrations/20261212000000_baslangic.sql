-- ============================================================================
--  CHECKPAPER — başlangıç şeması (M0)
--
--  Tüm tablolar ayrı `checkpaper` şemasındadır. Aynı Supabase projesindeki başka
--  uygulamaların (ör. Heatmap'in `public` tabloları) hiçbir nesnesine dokunulmaz.
--
--  Güvenlik:
--   - Her tabloda user_id + RLS (user_id = auth.uid()). `anon` şemayı hiç göremez.
--   - Bileşik yabancı anahtarlar, başkasının hedefine/cihazına satır bağlanmasını engeller.
--   - devices.anahtar_hash istemciye kapalıdır; devices'a doğrudan ekleme yapılamaz.
--
--  Hesaplanmış sonuçlar (gün durumu, halkalar, kalkan) saklanmaz; packages/core hesaplar.
-- ============================================================================

create schema if not exists checkpaper;

revoke all on schema checkpaper from public;
revoke all on schema checkpaper from anon;
grant usage on schema checkpaper to authenticated, service_role;

-- Fonksiyonlar varsayılan olarak kimseye açık değildir (PostgreSQL normalde EXECUTE'u PUBLIC'e verir).
-- Panelin çağıracağı her fonksiyon için ayrıca `grant execute ... to authenticated` yazılır.
-- Not: bu ayar yalnızca bu migration'ı çalıştıran rolün (Supabase'de postgres) fonksiyonlarına uygulanır.
alter default privileges in schema checkpaper revoke execute on functions from public, anon, authenticated;
alter default privileges in schema checkpaper grant execute on functions to service_role;

-- ----------------------------------------------------------------------------
--  Ayarlar (kullanıcı başına tek satır)
-- ----------------------------------------------------------------------------
create table checkpaper.ayarlar (
  user_id          uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  gun_baslangici   time not null default '04:00' check (gun_baslangici < '12:00'),
  uyanik_baslangic time not null default '08:00',
  uyanik_bitis     time not null default '24:00',
  gece_baslangici  time not null default '23:00',
  -- Şimdilik tek desteklenen saat dilimi; başka değerler core'da test edilince genişletilir.
  saat_dilimi      text not null default 'Europe/Istanbul' check (saat_dilimi = 'Europe/Istanbul'),
  guncellendi      timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
--  Hedefler (kimlik) ve sürümler (eşik geçmişi)
-- ----------------------------------------------------------------------------
create table checkpaper.goals (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  baslik            text not null check (char_length(trim(baslik)) between 1 and 80),
  metrik            text not null check (metrik ~ '^[a-z0-9_:.]{1,60}$'),
  periyot           text not null check (periyot in ('gunluk', 'haftalik')),
  yon               text not null check (yon in ('en_az', 'en_cok')),
  sira              integer not null default 0,
  arkaplanda_goster boolean not null default true,
  aktif             boolean not null default true,
  olusturuldu       timestamptz not null default now(),
  unique (id, user_id)
);

create index goals_user_idx on checkpaper.goals (user_id, sira);

-- Eşik değişikliği yeni sürüm açar; her gün, o gün geçerli sürümle değerlendirilir.
create table checkpaper.goal_versions (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid(),
  goal_id           uuid not null,
  gecerli_baslangic date not null,
  tam_esik          numeric not null check (tam_esik >= 0),
  bronz_esik        numeric check (bronz_esik >= 0),
  -- ISO hafta günleri: 1 = pazartesi ... 7 = pazar
  aktif_gunler      smallint[] not null default '{1,2,3,4,5,6,7}'
                    check (cardinality(aktif_gunler) between 1 and 7
                           and aktif_gunler <@ '{1,2,3,4,5,6,7}'::smallint[]),
  unique (goal_id, gecerli_baslangic),
  foreign key (goal_id, user_id) references checkpaper.goals (id, user_id) on delete cascade
);

create index goal_versions_user_idx on checkpaper.goal_versions (user_id);

-- ----------------------------------------------------------------------------
--  Cihazlar (anahtarın kendisi asla saklanmaz)
-- ----------------------------------------------------------------------------
create table checkpaper.devices (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  ad           text not null check (char_length(trim(ad)) between 1 and 60),
  tur          text not null check (tur in ('heatmap', 'android', 'lively')),
  kapsam       text[] not null default '{}'
               check (kapsam <@ '{okuma,oturum_yazma,metrik_yazma}'::text[]),
  -- 'ck_<önek>' arama içindir; Heatmap kullanıcı JWT'siyle yazdığında ikisi de boş kalır.
  anahtar_onek text unique check (anahtar_onek ~ '^ck_[a-z0-9]{8}$'),
  anahtar_hash bytea check (anahtar_hash is null or octet_length(anahtar_hash) = 32),
  olusturuldu  timestamptz not null default now(),
  son_gorulme  timestamptz,
  iptal_edildi timestamptz,
  check ((anahtar_onek is null) = (anahtar_hash is null)),
  unique (id, user_id)
);

create index devices_user_idx on checkpaper.devices (user_id);

-- İptal tek yönlüdür: boşken yazılan her değer sunucu saatine (now()) çevrilir,
-- bir kez dolduktan sonra değiştirilemez ve boşaltılamaz.
create function checkpaper.devices_iptal_koru() returns trigger
  language plpgsql
  security invoker
  set search_path = ''
as $$
begin
  if old.iptal_edildi is not null then
    if new.iptal_edildi is distinct from old.iptal_edildi then
      raise exception 'İptal edilmiş cihaz anahtarı geri açılamaz'
        using errcode = 'check_violation';
    end if;
  elsif new.iptal_edildi is not null then
    new.iptal_edildi := now();
  end if;
  return new;
end;
$$;

create trigger devices_iptal_koru
  before update on checkpaper.devices
  for each row execute function checkpaper.devices_iptal_koru();

-- ----------------------------------------------------------------------------
--  Oturumlar (aralık birleşimi için ham veri)
-- ----------------------------------------------------------------------------

-- Buluta adıyla gidebilecek uygulamalar (paket adı veya alan adı). Kullanıcıya ait veri değildir,
-- bu yüzden user_id yoktur; istemci rolleri okuyamaz ve yazamaz. Yeni uygulama bir migration'la eklenir.
create table checkpaper.izinli_uygulamalar (
  uygulama text primary key check (uygulama ~ '^[a-z0-9._-]{1,100}$')
);

insert into checkpaper.izinli_uygulamalar (uygulama) values
  ('instagram.com'),
  ('com.instagram.android'),
  ('x.com'),
  ('com.twitter.android'),
  ('tiktok.com'),
  ('com.zhiliaoapp.musically'),
  ('youtube.com'),
  ('com.google.android.youtube');

create table checkpaper.sessions (
  id               bigint generated always as identity primary key,
  user_id          uuid not null default auth.uid(),
  cihaz_id         uuid not null,
  -- Cihazın kendi oturum kimliği: tekrar gönderimde aynı satır güncellenir (upsert).
  -- Yalnızca UUID ya da hex hash kabul edilir; serbest metin (ör. pencere başlığı) giremez.
  kaynak_oturum_id text not null
                   check (kaynak_oturum_id ~ '^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32,64})$'),
  kategori         text not null check (kategori in ('ders', 'satranc', 'sosyal', 'diger')),
  -- Yalnızca izin listesindekiler adıyla gider, gerisi null (yalnızca kategori).
  uygulama         text references checkpaper.izinli_uygulamalar (uygulama),
  baslangic        timestamptz not null,
  bitis            timestamptz not null,
  check (bitis >= baslangic and bitis - baslangic <= interval '24 hours'),
  unique (cihaz_id, kaynak_oturum_id),
  foreign key (cihaz_id, user_id) references checkpaper.devices (id, user_id) on delete cascade
);

create index sessions_user_baslangic_idx on checkpaper.sessions (user_id, baslangic);

-- ----------------------------------------------------------------------------
--  Oturum olmayan günlük değerler (adım, uyku, antrenman...)
-- ----------------------------------------------------------------------------
create table checkpaper.daily_metrics (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tarih       date not null,
  metrik      text not null check (metrik ~ '^[a-z0-9_:.]{1,60}$'),
  kaynak      text not null check (kaynak in ('health_connect', 'hevy', 'chess_com')),
  deger       numeric not null check (deger >= 0),
  guncellendi timestamptz not null default now(),
  primary key (user_id, tarih, metrik, kaynak)
);

-- ----------------------------------------------------------------------------
--  Manuel tikler (o gün o hedefin otomatik değerini geçersiz kılar)
-- ----------------------------------------------------------------------------
create table checkpaper.manual_marks (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  goal_id uuid not null,
  tarih   date not null,
  deger   numeric not null check (deger >= 0),
  "not"   text not null default '' check (char_length("not") <= 200),
  unique (goal_id, tarih),
  foreign key (goal_id, user_id) references checkpaper.goals (id, user_id) on delete cascade
);

create index manual_marks_user_tarih_idx on checkpaper.manual_marks (user_id, tarih);

-- ============================================================================
--  İzinler
-- ============================================================================

-- Varsayılan yetkilerden gelmiş olabilecek her şeyi önce geri al: aşağıdaki izinler tek kaynak olsun.
-- (Tablo düzeyinde SELECT kalırsa devices.anahtar_hash'in sütun kısıtı anlamsızlaşır.)
revoke all on all tables in schema checkpaper from public, anon, authenticated;
revoke all on all sequences in schema checkpaper from public, anon, authenticated;
revoke execute on all functions in schema checkpaper from public, anon, authenticated;

-- service_role (Edge Functions) her şeye erişir; RLS'i zaten atlar.
grant all on all tables in schema checkpaper to service_role;
grant usage, select on all sequences in schema checkpaper to service_role;

-- authenticated: kendi verisini RLS altında yönetir.
grant select, insert, update, delete on
  checkpaper.ayarlar,
  checkpaper.goals,
  checkpaper.goal_versions,
  checkpaper.sessions,
  checkpaper.daily_metrics,
  checkpaper.manual_marks
to authenticated;

-- devices: anahtar_hash hariç okuma, yalnızca ad/iptal güncelleme (iptal tek yönlü: devices_iptal_koru),
-- silme. Ekleme RPC ile (M1).
grant select (id, user_id, ad, tur, kapsam, anahtar_onek, olusturuldu, son_gorulme, iptal_edildi)
  on checkpaper.devices to authenticated;
grant update (ad, iptal_edildi) on checkpaper.devices to authenticated;
grant delete on checkpaper.devices to authenticated;

-- ============================================================================
--  Row Level Security: her tabloda aynı sahiplik kuralı
-- ============================================================================

alter table checkpaper.ayarlar       enable row level security;
alter table checkpaper.goals         enable row level security;
alter table checkpaper.goal_versions enable row level security;
alter table checkpaper.devices       enable row level security;
alter table checkpaper.sessions      enable row level security;
alter table checkpaper.daily_metrics enable row level security;
alter table checkpaper.manual_marks  enable row level security;
-- Politikası bilinçli olarak yok: istemci rolleri erişemez. Yabancı anahtar kontrolü tablo sahibiyle yapılır.
alter table checkpaper.izinli_uygulamalar enable row level security;

-- ayarlar
create policy ayarlar_okuma on checkpaper.ayarlar for select to authenticated
  using ((select auth.uid()) = user_id);
create policy ayarlar_ekleme on checkpaper.ayarlar for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy ayarlar_guncelleme on checkpaper.ayarlar for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy ayarlar_silme on checkpaper.ayarlar for delete to authenticated
  using ((select auth.uid()) = user_id);

-- goals
create policy goals_okuma on checkpaper.goals for select to authenticated
  using ((select auth.uid()) = user_id);
create policy goals_ekleme on checkpaper.goals for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy goals_guncelleme on checkpaper.goals for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy goals_silme on checkpaper.goals for delete to authenticated
  using ((select auth.uid()) = user_id);

-- goal_versions
create policy goal_versions_okuma on checkpaper.goal_versions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy goal_versions_ekleme on checkpaper.goal_versions for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy goal_versions_guncelleme on checkpaper.goal_versions for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy goal_versions_silme on checkpaper.goal_versions for delete to authenticated
  using ((select auth.uid()) = user_id);

-- devices (insert politikası bilinçli olarak yok)
create policy devices_okuma on checkpaper.devices for select to authenticated
  using ((select auth.uid()) = user_id);
create policy devices_guncelleme on checkpaper.devices for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy devices_silme on checkpaper.devices for delete to authenticated
  using ((select auth.uid()) = user_id);

-- sessions
create policy sessions_okuma on checkpaper.sessions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy sessions_ekleme on checkpaper.sessions for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy sessions_guncelleme on checkpaper.sessions for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy sessions_silme on checkpaper.sessions for delete to authenticated
  using ((select auth.uid()) = user_id);

-- daily_metrics
create policy daily_metrics_okuma on checkpaper.daily_metrics for select to authenticated
  using ((select auth.uid()) = user_id);
create policy daily_metrics_ekleme on checkpaper.daily_metrics for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy daily_metrics_guncelleme on checkpaper.daily_metrics for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy daily_metrics_silme on checkpaper.daily_metrics for delete to authenticated
  using ((select auth.uid()) = user_id);

-- manual_marks
create policy manual_marks_okuma on checkpaper.manual_marks for select to authenticated
  using ((select auth.uid()) = user_id);
create policy manual_marks_ekleme on checkpaper.manual_marks for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy manual_marks_guncelleme on checkpaper.manual_marks for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy manual_marks_silme on checkpaper.manual_marks for delete to authenticated
  using ((select auth.uid()) = user_id);

-- PostgREST şema önbelleğini yenile
notify pgrst, 'reload schema';
