-- ============================================================================
--  Gece tasmasi: 04:00'u kesintisiz gecen ders blogu basladigi gune yazilir
--
--   - ayarlar.gece_tasmasi_baslangic: kuralin ilk gunu. NULL (varsayilan) = kapali.
--     Hesap istemcidedir (packages/core/src/tasma.ts, Android GeceTasmasi.kt); veritabani yalnizca
--     ayari tasir. Mevcut satirlar degismez, tablo yeniden yazilmaz (varsayilansiz NULL sutun).
--   - cihaz_okuma_verisi ayni alani arkaplana ve Android'e gonderir. Eski istemciler bilmedikleri
--     alani yok sayar; bu yuzden migration istemcilerden ONCE uygulanir.
-- ============================================================================

alter table checkpaper.ayarlar add column gece_tasmasi_baslangic date;

comment on column checkpaper.ayarlar.gece_tasmasi_baslangic is
  'Gece tasmasi kuralinin ilk gunu; NULL = kapali. Heatmap config gece_tasmasi_baslangic ile ayni olmali.';

-- ----------------------------------------------------------------------------
--  cihaz_okuma_verisi (M2'deki tanimin birebir kopyasi; tek fark ayarlar.gece_tasmasi_baslangic)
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
    ), '[]'::jsonb)
  );
end;
$$;

revoke execute on function checkpaper.cihaz_okuma_verisi(text) from public, anon, authenticated;
grant execute on function checkpaper.cihaz_okuma_verisi(text) to service_role;

notify pgrst, 'reload schema';
