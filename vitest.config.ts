import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: [
      'packages/*/src/**/*.test.ts',
      'apps/*/src/**/*.test.ts',
      // Edge Function istek/yanit mantigi (Web API'si; Deno'ya bagimli degil)
      'supabase/functions/**/*.test.ts',
    ],
  },
})
