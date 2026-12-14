package app.checkpaper.android

import java.time.Instant
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * `core` ile eşdeğerlik: aynı fixture'ı `apps/wallpaper/src/veri/android-ozet.test.ts` de okur; beklenenler
 * `durumOzeti` çıktısından üretilmiştir (zincir, kalkan hakkı, unvan, kalkan notu, bugünün kartları).
 */
class OzetHesabiTest {
    private fun dosya(): JSONObject {
        val akis = javaClass.classLoader!!.getResourceAsStream("ozet_vakalari.json")
        assertNotNull("ozet_vakalari.json bulunamadı", akis)
        return JSONObject(akis!!.bufferedReader(Charsets.UTF_8).use { it.readText() })
    }

    @Test
    fun fixtureVakalariCoreIleAyniSonucuVerir() {
        val dosya = dosya()
        val veri = dosya.getJSONObject("veri")
        val vakalar = dosya.getJSONArray("vakalar")
        assertTrue(vakalar.length() >= 4)
        for (i in 0 until vakalar.length()) {
            val vaka = vakalar.getJSONObject(i)
            val ad = vaka.getString("ad")
            val simdi = Instant.parse(vaka.getString("simdi")).toEpochMilli()
            val beklenen = vaka.getJSONObject("beklenen")
            val ozet = OzetHesabi.hesapla(veri, simdi)

            assertEquals("$ad: zincir", beklenen.getInt("zincir"), ozet.zincir)
            assertEquals("$ad: hak", beklenen.getInt("hak"), ozet.hak)
            assertEquals("$ad: unvan", beklenen.getString("unvan"), ozet.unvan)
            assertEquals("$ad: kalkan notu", beklenen.getBoolean("kalkanKullanildi"), ozet.kalkanKullanildi)

            val kartlar = beklenen.getJSONArray("kartlar")
            assertEquals("$ad: kart sayısı", kartlar.length(), ozet.kartlar.size)
            for (k in 0 until kartlar.length()) {
                val b = kartlar.getJSONObject(k)
                val kart = ozet.kartlar[k]
                assertEquals("$ad: kart sırası", b.getString("hedefId"), kart.hedefId)
                assertEquals("$ad: ${kart.hedefId} sonuç", b.getString("sonuc"), kart.sonuc)
                assertEquals("$ad: ${kart.hedefId} değer metni", b.getString("degerMetni"), kart.degerMetni)
                if (b.isNull("deger")) {
                    assertNull("$ad: ${kart.hedefId} değer", kart.deger)
                } else {
                    assertEquals("$ad: ${kart.hedefId} değer", b.getDouble("deger"), kart.deger!!, 1e-9)
                }
            }
        }
    }

    @Test
    fun ozetJsonaYazilipGeriOkunur() {
        val dosya = dosya()
        val vaka = dosya.getJSONArray("vakalar").getJSONObject(0)
        val ozet = OzetHesabi.hesapla(
            dosya.getJSONObject("veri"),
            Instant.parse(vaka.getString("simdi")).toEpochMilli(),
        )
        val geri = WidgetOzeti.jsondan(ozet.jsonMetni())
        assertEquals(ozet, geri)
    }

    @Test
    fun bozukVeyaBosJsonNullVerir() {
        assertNull(WidgetOzeti.jsondan(null))
        assertNull(WidgetOzeti.jsondan(""))
        assertNull(WidgetOzeti.jsondan("{bozuk"))
        assertFalse(OzetHesabi.unvan(0).isEmpty())
        assertEquals("Efsane Zincir", OzetHesabi.unvan(60))
    }
}
