package app.checkpaper.android

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PayloadTest {
    private val ornek = Oturum("com.instagram.android", "sosyal", 1_765_706_400_000L, 1_765_706_730_250L)

    @Test
    fun oturumKimligiSunucununKabulEttigiBicimdedir() {
        val kimlik = Payload.oturumKimligi(ornek)
        // supabase/migrations: ^([uuid]|[0-9a-f]{32,64})$
        assertTrue(Regex("^[0-9a-f]{64}$").matches(kimlik))
    }

    @Test
    fun oturumKimligiKararliVeBenzersizdir() {
        assertEquals(Payload.oturumKimligi(ornek), Payload.oturumKimligi(ornek.copy(bitisMs = 1L)))
        assertNotEquals(Payload.oturumKimligi(ornek), Payload.oturumKimligi(ornek.copy(baslangicMs = 1L)))
        assertNotEquals(Payload.oturumKimligi(ornek), Payload.oturumKimligi(ornek.copy(paket = "com.twitter.android")))
    }

    @Test
    fun govdeSozlesmeyeUyar() {
        val govde = JSONObject(Payload.oturumlarGovdesi(listOf(ornek)))
        assertEquals(1, govde.getInt("surum"))
        val satir = govde.getJSONArray("oturumlar").getJSONObject(0)
        assertEquals(setOf("id", "kategori", "uygulama", "baslangic", "bitis"), satir.keys().asSequence().toSet())
        assertEquals("sosyal", satir.getString("kategori"))
        assertEquals("com.instagram.android", satir.getString("uygulama"))
        // Sunucu deseni: UTC, 'Z' ile biten ISO-8601
        val zaman = Regex("^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d{1,9})?Z$")
        assertTrue(zaman.matches(satir.getString("baslangic")))
        assertTrue(zaman.matches(satir.getString("bitis")))
        assertEquals("2025-12-14T10:00:00Z", satir.getString("baslangic"))
        assertEquals("2025-12-14T10:05:30.250Z", satir.getString("bitis"))
    }

    @Test
    fun bosListeGecerliBirGovdeUretir() {
        val govde = JSONObject(Payload.oturumlarGovdesi(emptyList()))
        assertEquals(0, govde.getJSONArray("oturumlar").length())
    }

    @Test
    fun govdedePenceremBasligiGibiAlanYoktur() {
        val metin = Payload.oturumlarGovdesi(listOf(ornek))
        assertFalse(metin.contains("baslik"))
        assertFalse(metin.contains("sinif"))
    }

    @Test
    fun hataOzetiSunucuAyrintisiniKullanir() {
        assertEquals(
            "HTTP 400: Oturum bitis zamani gelecekte olamaz",
            Payload.hataOzeti(400, """{"hata":"gecersiz_veri","ayrinti":"Oturum bitis zamani gelecekte olamaz"}"""),
        )
        assertEquals("HTTP 401: yetkisiz", Payload.hataOzeti(401, """{"hata":"yetkisiz"}"""))
    }

    @Test
    fun hataOzetiJsonOlmayanGovdeyiKirpar() {
        assertEquals("HTTP 502: Bad Gateway", Payload.hataOzeti(502, "  Bad Gateway \n"))
        assertEquals("HTTP 500", Payload.hataOzeti(500, ""))
        assertTrue(Payload.hataOzeti(500, "x".repeat(1000)).length <= 140)
    }
}
