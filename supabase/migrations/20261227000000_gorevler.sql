-- ============================================================================
--  Görevler tablosu (tek seferlik işler; hedeflerden ayrıdır ve zinciri etkilemez).
--  Bu migration, görevler ekranını içeren panel sürümünden ÖNCE uygulanmalıdır.
-- ============================================================================

create table checkpaper.gorevler (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  baslik text not null
    check (char_length(btrim(baslik)) between 1 and 120 and char_length(baslik) <= 120),
  is_adi text not null default ''
    check (char_length(is_adi) <= 60),
  aciklama text not null default ''
    check (char_length(aciklama) <= 4000),
  gun date,
  hafta date
    check (hafta is null or extract(isodow from hafta) = 1),
  son_tarih timestamptz,
  tahmini_dk integer
    check (tahmini_dk is null or tahmini_dk between 1 and 6000),
  zorluk text
    check (zorluk is null or zorluk in ('kolay', 'orta', 'zor')),
  yapildi timestamptz,
  olusturuldu timestamptz not null default now(),
  guncellendi timestamptz not null default now(),
  check (gun is null or hafta is null)
);

create index gorevler_user_olusturuldu_idx
  on checkpaper.gorevler (user_id, olusturuldu);

create trigger gorevler_guncellendi
  before update on checkpaper.gorevler
  for each row execute function checkpaper.guncellendi_yenile();

revoke all on table checkpaper.gorevler from public, anon, authenticated;
grant select, insert, update, delete on table checkpaper.gorevler to authenticated;
grant all on table checkpaper.gorevler to service_role;

alter table checkpaper.gorevler enable row level security;

create policy "gorevler_select_sahip" on checkpaper.gorevler
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "gorevler_insert_sahip" on checkpaper.gorevler
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "gorevler_update_sahip" on checkpaper.gorevler
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "gorevler_delete_sahip" on checkpaper.gorevler
  for delete to authenticated
  using ((select auth.uid()) = user_id);

notify pgrst, 'reload schema';
