import { dehydrate, QueryClient } from '@tanstack/react-query'
import { expect, it } from 'vitest'

import { gecicilerOlmadan, kayitGecerliMi } from './onbellek.ts'
import { SORGU_ANAHTARLARI } from './sorgular.ts'

const SIMDI = Date.parse('2027-01-10T12:00:00Z')
const kayit = {
  surum: 1,
  kullanici: { id: 'a', email: 'a@ornek.com' },
  kaydedildiMs: SIMDI - 86_400_000,
  durum: { queries: [], mutations: [] },
}

it('yalnız güncel biçimdeki, eskimemiş kayıt okunur', () => {
  expect(kayitGecerliMi(kayit, SIMDI)).toBe(true)
  expect(kayitGecerliMi({ ...kayit, surum: 0 }, SIMDI)).toBe(false)
  expect(kayitGecerliMi({ ...kayit, kaydedildiMs: SIMDI - 31 * 86_400_000 }, SIMDI)).toBe(false)
  expect(kayitGecerliMi({ ...kayit, kullanici: undefined }, SIMDI)).toBe(false)
  expect(kayitGecerliMi(undefined, SIMDI)).toBe(false)
})

it('sunucuya gitmemiş görev kayda girmez, ekrandaki listede kalır', () => {
  const istemci = new QueryClient()
  istemci.setQueryData(SORGU_ANAHTARLARI.gorevler, [{ id: 'a' }, { id: 'gecici:1' }])
  istemci.setQueryData(SORGU_ANAHTARLARI.dersler, [{ id: 'd' }])
  const { queries } = gecicilerOlmadan(dehydrate(istemci))
  expect(queries.map((q) => q.state.data)).toEqual([[{ id: 'a' }], [{ id: 'd' }]])
  expect(istemci.getQueryData(SORGU_ANAHTARLARI.gorevler)).toHaveLength(2)
})
