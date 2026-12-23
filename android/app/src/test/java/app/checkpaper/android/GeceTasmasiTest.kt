package app.checkpaper.android

import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** `core/tasma.ts` ve Heatmap ile eşdeğerlik: üçü de `tasma_vakalari.json` dosyasını okur. */
class GeceTasmasiTest {
    private val zone = ZoneId.of("Europe/Istanbul")

    private fun dosya(): JSONObject {
        val akis = javaClass.classLoader!!.getResourceAsStream("tasma_vakalari.json")
        assertNotNull("tasma_vakalari.json bulunamadı", akis)
        return JSONObject(akis!!.bufferedReader(Charsets.UTF_8).use { it.readText() })
    }

    private fun ms(yerel: String): Long = LocalDateTime.parse(yerel).atZone(zone).toInstant().toEpochMilli()

    private fun oturum(kategori: String, bas: String, bit: String): JSONObject = JSONObject()
        .put("kategori", kategori).put("uygulama", JSONObject.NULL)
        .put("baslangic", LocalDateTime.parse(bas).atZone(zone).toOffsetDateTime().toString())
        .put("bitis", LocalDateTime.parse(bit).atZone(zone).toOffsetDateTime().toString())

    private fun ayarlar(gunBaslangici: String, tasma: Any?): JSONObject = JSONObject()
        .put("gun_baslangici", gunBaslangici)
        .put("gece_tasmasi_baslangic", tasma ?: JSONObject.NULL)

    @Test
    fun ortakVakalar() {
        val dosya = dosya()
        assertEquals(GeceTasmasi.EN_COK_ARA_DK, dosya.getInt("araSiniriDk"))
        assertEquals(GeceTasmasi.TAVAN.toString(), dosya.getString("tavan"))
        val vakalar = dosya.getJSONArray("vakalar")
        assertTrue(vakalar.length() >= 15)
        for (i in 0 until vakalar.length()) {
            val vaka = vakalar.getJSONObject(i)
            val ad = vaka.getString("ad")
            val tasmaTarihi = if (vaka.isNull("tasmaBaslangic")) null else vaka.getString("tasmaBaslangic")
            val ayar = UyariHesabi.ayarlariOku(ayarlar(vaka.getString("gunBaslangici"), tasmaTarihi))
            val oturumlar = JSONArray()
            val ham = vaka.getJSONArray("oturumlar")
            for (k in 0 until ham.length()) {
                val o = ham.getJSONArray(k)
                oturumlar.put(oturum(o.getString(0), o.getString(1), o.getString(2)))
            }
            val tasma = OzetHesabi.geceTasmasi(oturumlar, ayar)

            val sinir = vaka.getJSONObject("sinir")
            for (gun in sinir.keys()) {
                assertEquals("$ad: sınır $gun", ms(sinir.getString(gun)), tasma.sinirMs(LocalDate.parse(gun)))
            }

            val dilimler = OzetHesabi.gunlereDilimle(oturumlar, ayar, tasma)
            val dakikalar = vaka.getJSONObject("dakikalar")
            for (kategori in dakikalar.keys()) {
                val gunler = dakikalar.getJSONObject(kategori)
                for (gun in gunler.keys()) {
                    val parcalar = dilimler[LocalDate.parse(gun)].orEmpty().filter { it.kategori == kategori }
                        .map { longArrayOf(it.baslangicMs, it.bitisMs) }
                    val dk = UyariHesabi.birlesikSureMs(ArrayList(parcalar)) / 60_000L
                    assertEquals("$ad: $kategori $gun", gunler.getInt(gun).toLong(), dk)
                }
            }

            val aktif = vaka.getJSONObject("aktifGun")
            for (simdi in aktif.keys()) {
                assertEquals("$ad: gün $simdi", aktif.getString(simdi), tasma.aktifGun(ms(simdi)).toString())
            }
        }
    }

    /** Gün değeri 04:00'te ikinci kez kırpılmamalı: 23:00-05:15 bloğu dünün 375 dakikasıdır. */
    @Test
    fun widgetKartiTasanDakikalariKirpmaz() {
        val veri = JSONObject()
            .put("ayarlar", ayarlar("04:00", "2026-12-01"))
            .put(
                "goals",
                JSONArray().put(
                    JSONObject().put("id", "ders").put("baslik", "Ders").put("metrik", "ders_dk")
                        .put("periyot", "gunluk").put("yon", "en_az").put("sira", 1)
                        .put("arkaplanda_goster", true).put("bitis_tarihi", JSONObject.NULL),
                ),
            )
            .put(
                "goal_versions",
                JSONArray().put(
                    JSONObject().put("id", "s1").put("goal_id", "ders").put("gecerli_baslangic", "2026-12-20")
                        .put("tam_esik", 360).put("bronz_esik", 60)
                        .put("aktif_gunler", JSONArray(listOf(1, 2, 3, 4, 5, 6, 7))),
                ),
            )
            .put("manual_marks", JSONArray())
            .put("daily_metrics", JSONArray())
            .put("sessions", JSONArray().put(oturum("ders", "2026-12-22T23:00:00", "2026-12-23T05:15:00")))

        val gece = OzetHesabi.hesapla(veri, ms("2026-12-23T05:20:00"))
        assertEquals("2026-12-22", gece.bugun)
        assertEquals(375.0, gece.kartlar.single().deger!!, 1e-9)
        assertEquals("tam", gece.kartlar.single().sonuc)
        assertEquals(1, gece.zincir)

        val sabah = OzetHesabi.hesapla(veri, ms("2026-12-23T08:00:00"))
        assertEquals("2026-12-23", sabah.bugun)
        assertEquals("dünün halkası korunur", 1, sabah.zincir)
    }
}
