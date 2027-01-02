import { createClient } from '@supabase/supabase-js'

import type { Database } from './db/sema.ts'

/** `npm run demo`: örnek veriyle, ağa çıkmadan çalışır. Normal derlemede bu dal hiç pakete girmez. */
export const DEMO = import.meta.env.MODE === 'demo'
const demo = import.meta.env.MODE === 'demo' ? await import('./demo/sahteSunucu.ts') : null
demo?.demoOturumunuAc()

const url = demo ? demo.DEMO_ADRESI : (import.meta.env.VITE_SUPABASE_URL?.trim() ?? '')
const anahtar = demo ? 'demo' : (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '')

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
        auth: {
          persistSession: true,
          autoRefreshToken: !demo,
          ...(demo ? { storageKey: demo.DEMO_OTURUM_ANAHTARI } : {}),
        },
        ...(demo ? { global: { fetch: demo.demoFetchYap() } } : {}),
      })
    : null
