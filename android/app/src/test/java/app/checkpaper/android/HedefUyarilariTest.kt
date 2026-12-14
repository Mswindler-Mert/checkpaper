package app.checkpaper.android

import java.time.Instant
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * `core` ile eşdeğerlik: aynı fixture'ı `apps/wallpaper/src/veri/android-uyari.test.ts` de okur ve
 * beklenen değerleri core hesabıyla doğrular.
 */
class HedefUyarilariTest {
    private fun vakalar(): JSONArray {
        val akis = javaClass.classLoader!!.getResourceAsStream("uyari_vakalari.json")
        assertNotNull("uyari_vakalari.json bulunamadı", akis)
        return JSONArray(akis!!.bufferedReader(Charsets.UTF_8).use { it.readText() })
    }

    @Test
    fun fixtureVakalariCoreIleAyniSonucuVerir() {
        val vakalar = vakalar()
        assertTrue(vakalar.length() >= 8)
        for (i in 0 until vakalar.length()) {
            val vaka = vakalar.getJSONObject(i)
            val ad = vaka.getString("ad")
            val simdi = Instant.parse(vaka.getString("simdi")).toEpochMilli()
            val olcumler = UyariHesabi.olc(vaka.getJSONObject("veri"), simdi)
            val beklenen = vaka.getJSONArray("beklenen")

            assertEquals("$ad: ölçüm sayısı", beklenen.length(), olcumler.size)
            for (k in 0 until beklenen.length()) {
                val b = beklenen.getJSONObject(k)
                val bulunan = olcumler.firstOrNull { it.hedefId == b.getString("hedefId") }
                assertNotNull("$ad: ${b.getString("hedefId")} yok", bulunan)
                assertEquals("$ad: değer", b.getDouble("degerDk"), bulunan!!.degerDk, 1e-9)
                assertEquals("$ad: limit", b.getDouble("limitDk"), bulunan.limitDk, 1e-9)
                assertEquals("$ad: durum", b.getString("durum"), bulunan.durum.name)
            }
        }
    }

    @Test
    fun birlesikSureOrtusenVeBitisikAraliklariBirKezSayar() {
        val sure = UyariHesabi.birlesikSureMs(
            listOf(longArrayOf(0, 10), longArrayOf(10, 20), longArrayOf(5, 12), longArrayOf(30, 40)),
        )
        assertEquals(30L, sure)
        assertEquals(0L, UyariHesabi.birlesikSureMs(emptyList()))
    }

    @Test
    fun tempoSiniri() {
        assertEquals(TempoDurumu.YOLUNDA, UyariHesabi.tempo(47.0, 60.0))
        assertEquals(TempoDurumu.GERIDE, UyariHesabi.tempo(48.0, 60.0))
        assertEquals(TempoDurumu.GERIDE, UyariHesabi.tempo(60.0, 60.0))
        assertEquals(TempoDurumu.YETISMEZ, UyariHesabi.tempo(60.5, 60.0))
        // Limit 0 (gece kuralı): ilk dakika aşımdır, 0 dk yolundadır.
        assertEquals(TempoDurumu.YOLUNDA, UyariHesabi.tempo(0.0, 0.0))
        assertEquals(TempoDurumu.YETISMEZ, UyariHesabi.tempo(1.0, 0.0))
    }

    @Test
    fun kanonikPaketAdlariAlanAdinaIner() {
        assertEquals("instagram.com", UyariHesabi.kanonik("com.instagram.android"))
        assertEquals("x.com", UyariHesabi.kanonik(" COM.TWITTER.ANDROID "))
        assertEquals("youtube.com", UyariHesabi.kanonik("com.google.android.youtube"))
        assertEquals("tiktok.com", UyariHesabi.kanonik("com.zhiliaoapp.musically"))
        assertEquals("reddit.com", UyariHesabi.kanonik("reddit.com"))
        assertNull(UyariHesabi.kanonik(null))
        assertNull(UyariHesabi.kanonik("  "))
    }

    @Test
    fun bozukVeriIstisnaFirlatmazBosDoner() {
        assertEquals(0, UyariHesabi.olc(JSONObject(), 1_000L).size)
    }
}
