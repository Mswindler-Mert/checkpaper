import { createClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'

import { DEMO_ADRESI, demoFetchYap } from './sahteSunucu.ts'

const istemciYap = () =>
  createClient(DEMO_ADRESI, 'demo', {
    db: { schema: 'checkpaper' },
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: demoFetchYap(new Date('2027-01-02T14:47:00+03:00')) },
  })

describe('deneme modu sunucusu', () => {
  it('sayfalı okumada toplam sayıyı verir', async () => {
    const { data, count } = await istemciYap()
      .from('sessions')
      .select('kategori', { count: 'exact' })
      .order('id')
      .range(0, 9)
    expect(data).toHaveLength(10)
    expect(count).toBeGreaterThan(500)
  })

  it('hedefleri sürümleriyle birlikte döndürür', async () => {
    const { data } = await istemciYap().from('goals').select('*, goal_versions(*)')
    expect(data?.every((h) => h.goal_versions.length === 1)).toBe(true)
  })

  it('biten tekrarlı görevin sonraki kopyasını açar', async () => {
    const istemci = istemciYap()
    const { data: once } = await istemci.from('gorevler').select('*').eq('tekrar', 'gunluk')
    const gorev = once?.[0]
    await istemci.from('gorevler').update({ yapildi: '2027-01-02T12:00:00Z' }).eq('id', gorev.id)
    const { data: sonra } = await istemci.from('gorevler').select('*').eq('baslik', gorev.baslik)
    expect(sonra?.map((g) => [g.gun, g.tekrar])).toEqual([
      ['2027-01-02', null],
      ['2027-01-03', 'gunluk'],
    ])
  })

  it('aynı gün ve hedef için işareti çoğaltmaz, siler', async () => {
    const istemci = istemciYap()
    const isaret = { goal_id: 'hedef-adim', tarih: '2027-01-02', deger: 9000, not: '' }
    const cakisma = { onConflict: 'goal_id,tarih' }
    await istemci.from('manual_marks').upsert(isaret, cakisma)
    await istemci.from('manual_marks').upsert({ ...isaret, deger: 9500 }, cakisma)
    const degerler = async () => {
      const { data } = await istemci
        .from('manual_marks')
        .select('deger')
        .eq('goal_id', 'hedef-adim')
      return data?.map((i) => i.deger)
    }
    expect(await degerler()).toEqual([9500])
    await istemci.from('manual_marks').delete().eq('goal_id', 'hedef-adim')
    expect(await degerler()).toEqual([])
  })
})
