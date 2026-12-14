package app.checkpaper.android

import java.io.IOException
import java.time.Instant
import java.time.ZoneId
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WidgetTest {
    private class SahteDepo : WidgetDeposu {
        override var widgetOzeti: String? = null
        override var widgetDurumu: String? = null
    }

    private fun fixture(): JSONObject {
        val akis = javaClass.classLoader!!.getResourceAsStream("ozet_vakalari.json")
        assertNotNull(akis)
        return JSONObject(akis!!.bufferedReader(Charsets.UTF_8).use { it.readText() })
    }

    private fun kart(yon: String, sonuc: String, oran: Int, baslik: String = "Hedef") = WidgetKarti(
        hedefId = "h", baslik = baslik, degerMetni = "10", limitMetni = "60", birim = "dk",
        yon = yon, sonuc = sonuc, deger = 10.0, oran = oran,
    )

    @Test
    fun cubukTuruYonVeSonucaGoreSecilir() {
        assertEquals("tam", WidgetMetni.cubukTuru(kart("en_az", "tam", 100)))
        assertEquals("bronz", WidgetMetni.cubukTuru(kart("en_az", "bronz", 40)))
        assertEquals("devam", WidgetMetni.cubukTuru(kart("en_az", "yok", 10)))
        assertEquals("devam", WidgetMetni.cubukTuru(kart("en_cok", "tam", 50)))
        assertEquals("bronz", WidgetMetni.cubukTuru(kart("en_cok", "tam", 85)))
        assertEquals("bronz", WidgetMetni.cubukTuru(kart("en_cok", "bronz", 100)))
        assertEquals("asim", WidgetMetni.cubukTuru(kart("en_cok", "yok", 100)))
    }

    @Test
    fun satirMetinleri() {
        assertEquals("✓ Adım", WidgetMetni.satirBasligi(kart("en_az", "tam", 100, "Adım")))
        assertEquals("Sosyal", WidgetMetni.satirBasligi(kart("en_cok", "tam", 20, "Sosyal")))
        assertEquals("10 / 60 dk", WidgetMetni.satirDegeri(kart("en_az", "yok", 16)))
        assertEquals("10 / ≤ 60 dk", WidgetMetni.satirDegeri(kart("en_cok", "tam", 16)))
        val tik = kart("en_az", "yok", 0).copy(birim = "tik", degerMetni = "—", limitMetni = "1")
        assertEquals("— / 1", WidgetMetni.satirDegeri(tik))
    }

    @Test
    fun ustMetinler() {
        val ozet = WidgetOzeti("2026-12-14", 12, 1, "Haftalık Zincir", true, emptyList(), 0L)
        assertEquals("🔥 12 gün", WidgetMetni.zincirMetni(ozet))
        assertEquals("Haftalık Zincir · 🛡 1 · kalkan kullanıldı", WidgetMetni.altMetni(ozet))
        assertEquals("Başlangıç", WidgetMetni.altMetni(ozet.copy(hak = 0, kalkanKullanildi = false, unvan = "Başlangıç")))
        val saat = Instant.parse("2026-12-14T11:32:00Z").toEpochMilli()
        val tz = ZoneId.of("Europe/Istanbul")
        assertEquals("Son: 14:32", WidgetMetni.guncellemeMetni(saat, tz))
        assertEquals("Son: 14:32", WidgetMetni.ustNot(null, saat, tz))
        assertEquals("⚠ ağ hatası", WidgetMetni.ustNot("Güncellenemedi: ağ hatası", saat, tz))
        assertEquals("Güncelleniyor…", WidgetMetni.ustNot("Güncelleniyor…", saat, tz))
    }

    @Test
    fun satirPlaniFazlaHedefiOzetNotunaCevirir() {
        assertEquals(0 to 0, WidgetMetni.satirPlani(0))
        assertEquals(5 to 0, WidgetMetni.satirPlani(5))
        assertEquals(4 to 2, WidgetMetni.satirPlani(6))
        assertEquals(4 to 5, WidgetMetni.satirPlani(9))
        assertEquals("+2 hedef daha", WidgetMetni.fazlaMetni(2))
    }

    @Test
    fun esitleyiciBasariyaOzetiYazarVeDurumuTemizler() {
        val dosya = fixture()
        val yanit = JSONObject().put("surum", 1).put("veri", dosya.getJSONObject("veri")).toString()
        val depo = SahteDepo().also { it.widgetDurumu = "eski hata" }
        val kaynak = object : HedefKaynagi {
            override fun cek(adres: String, anahtar: String) = SunucuYaniti(200, yanit)
        }
        val simdi = Instant.parse(dosya.getJSONArray("vakalar").getJSONObject(0).getString("simdi")).toEpochMilli()
        assertTrue(WidgetEsitleyici(kaynak, depo).calistir("https://x.supabase.co/functions/v1/cihaz", "ck_a_b", simdi))
        assertNull(depo.widgetDurumu)
        assertEquals(12, WidgetOzeti.jsondan(depo.widgetOzeti)!!.zincir)
    }

    @Test
    fun esitleyiciHatadaSonIyiOzetiKorur() {
        val depo = SahteDepo().also { it.widgetOzeti = "{\"iyi\":true}" }
        val ag = object : HedefKaynagi {
            override fun cek(adres: String, anahtar: String): SunucuYaniti = throw IOException("yok")
        }
        assertFalse(WidgetEsitleyici(ag, depo).calistir("https://x.supabase.co/functions/v1/cihaz", "ck_a_b", 0L))
        assertEquals("{\"iyi\":true}", depo.widgetOzeti)
        assertEquals("Güncellenemedi: ağ hatası", depo.widgetDurumu)

        val bozuk = object : HedefKaynagi {
            override fun cek(adres: String, anahtar: String) = SunucuYaniti(200, "{bozuk")
        }
        assertFalse(WidgetEsitleyici(bozuk, depo).calistir("https://x.supabase.co/functions/v1/cihaz", "ck_a_b", 0L))
        assertEquals("Güncellenemedi: beklenmeyen yanıt", depo.widgetDurumu)

        val yetkisiz = object : HedefKaynagi {
            override fun cek(adres: String, anahtar: String) = SunucuYaniti(401, "{}")
        }
        assertFalse(WidgetEsitleyici(yetkisiz, depo).calistir("https://x.supabase.co/functions/v1/cihaz", "ck_a_b", 0L))
        assertTrue(depo.widgetDurumu!!.startsWith("Güncellenemedi"))
        assertEquals("{\"iyi\":true}", depo.widgetOzeti)
    }
}
