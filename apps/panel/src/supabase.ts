import { createClient } from '@supabase/supabase-js'

import type { Database } from './db/sema.ts'

const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const anahtar = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''

/**
 * Panelin Supabase istemcisi. URL ve publishable key herkese açık değerlerdir; yetki RLS'tedir.
 * Ayar yoksa (ör. .env.local doldurulmamışsa) `null` olur ve arayüz bunu açıkça söyler.
 *
 * Tüm sorgular `checkpaper` şemasına gider; Heatmap'in `public` tablolarına dokunulmaz.
 */
export const supabase =
  url && anahtar
    ? createClient<Database, 'checkpaper'>(url, anahtar, {
        db: { schema: 'checkpaper' },
        auth: { persistSession: true, autoRefreshToken: true },
      })
    : null
