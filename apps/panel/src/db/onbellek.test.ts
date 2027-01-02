import { expect, it } from 'vitest'

import { kayitGecerliMi } from './onbellek.ts'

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
