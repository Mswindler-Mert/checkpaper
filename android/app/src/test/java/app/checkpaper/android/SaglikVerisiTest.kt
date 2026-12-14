package app.checkpaper.android

import java.io.IOException
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SaglikVerisiTest {
    private class SahteDepo(override var saglikGonder: Boolean = true) : SaglikDurumDeposu {
        override var saglikSonBasariliMs: Long = 0L
    }

    private class Istemci(val yanit: () -> SunucuYaniti) : EsitlemeIstemcisi {
        val govdeler = ArrayList<String>()
        override fun gonder(adres: String, anahtar: String, govde: String): SunucuYaniti {
            govdeler.add(govde)
            return yanit()
        }
    }

    private fun kaynak(sonuc: () -> SaglikOkuma) = object : SaglikKaynagi {
        override fun oku(gunSayisi: Int, simdiMs: Long, arkaPlan: Boolean) = sonuc()
    }

    private val gunler = listOf(
        SaglikGunu("2026-12-12", 8_000, 400),
        SaglikGunu("2026-12-13", null, 0),
        SaglikGunu("2026-12-14", 3_250, null),
    )

    @Test
    fun govdeYalnizcaPozitifDegerleriMetrikSatiriOlarakYazar() {
        val json = JSONObject(SaglikPayload.govde(gunler)!!)
        assertEquals(1, json.getInt("surum"))
        val dizi = json.getJSONArray("metrikler")
        val satirlar = (0 until dizi.length()).map { dizi.getJSONObject(it) }
            .map { Triple(it.getString("tarih"), it.getString("metrik"), it.getLong("deger")) }
        assertEquals(
            listOf(
                Triple("2026-12-12", "adim", 8_000L),
                Triple("2026-12-12", "uyku_dk", 400L),
                Triple("2026-12-14", "adim", 3_250L),
            ),
            satirlar,
        )
        // Yalnızca sözleşmedeki alanlar: oturum alanı yok.
        assertFalse(json.has("oturumlar"))
    }

    @Test
    fun govdeSunucuSiniriniAsmaz() {
        val json = JSONObject(SaglikPayload.govde(listOf(SaglikGunu("2026-12-14", 999_999, 5_000)))!!)
        val dizi = json.getJSONArray("metrikler")
        assertEquals(200_000L, dizi.getJSONObject(0).getLong("deger"))
        assertEquals(1_440L, dizi.getJSONObject(1).getLong("deger"))
    }

    @Test
    fun gonderilecekVeriYoksaGovdeNullDoner() {
        assertNull(SaglikPayload.govde(emptyList()))
        assertNull(SaglikPayload.govde(listOf(SaglikGunu("2026-12-14", null, 0))))
    }

    @Test
    fun ozellikKapaliysaHicOkumaYapmazVeNullDoner() {
        var okundu = false
        val e = SaglikEsitleyici(kaynak { okundu = true; SaglikOkuma.Tamam(gunler) }, Istemci { SunucuYaniti(200, "{}") }, SahteDepo(false))
        assertNull(e.esitle("https://x/functions/v1/cihaz", "ck", 1L, arkaPlan = false))
        assertFalse(okundu)
    }

    @Test
    fun basariliGonderimSonZamaniYazarVeParcaIstegiAtar() {
        val depo = SahteDepo()
        val istemci = Istemci { SunucuYaniti(200, "{}") }
        val not = SaglikEsitleyici(kaynak { SaglikOkuma.Tamam(gunler) }, istemci, depo)
            .esitle("https://x/functions/v1/cihaz", "ck", 5_000L, arkaPlan = false)
        assertEquals("Gönderildi (3 gün)", not)
        assertEquals(5_000L, depo.saglikSonBasariliMs)
        assertEquals(1, istemci.govdeler.size)
    }

    @Test
    fun securityExceptionYakalanirVeNotOlur() {
        val istemci = Istemci { SunucuYaniti(200, "{}") }
        val not = SaglikEsitleyici(kaynak { throw SecurityException("izin yok") }, istemci, SahteDepo())
            .esitle("https://x/functions/v1/cihaz", "ck", 1L, arkaPlan = true)
        assertTrue(not!!.contains("izni"))
        assertTrue(istemci.govdeler.isEmpty())
    }

    @Test
    fun healthConnectKurulDegilseYadaBaskaHataVarsaIstisnaFirlatmaz() {
        val istemci = Istemci { SunucuYaniti(200, "{}") }
        val yok = SaglikEsitleyici(kaynak { SaglikOkuma.Atlandi("Health Connect bu cihazda yok") }, istemci, SahteDepo())
            .esitle("https://x/functions/v1/cihaz", "ck", 1L, arkaPlan = false)
        assertEquals("Health Connect bu cihazda yok", yok)

        val bozuk = SaglikEsitleyici(kaynak { throw IllegalStateException("HC yok") }, istemci, SahteDepo())
            .esitle("https://x/functions/v1/cihaz", "ck", 1L, arkaPlan = false)
        assertTrue(bozuk!!.contains("IllegalStateException"))
        assertTrue(istemci.govdeler.isEmpty())
    }

    @Test
    fun sunucuVeAgHatalariNotOlurSonBasariliIlerlemez() {
        val depo = SahteDepo()
        val k = kaynak { SaglikOkuma.Tamam(gunler) }
        val kapsam = SaglikEsitleyici(k, Istemci { SunucuYaniti(403, """{"hata":"kapsam_yok"}""") }, depo)
            .esitle("https://x/functions/v1/cihaz", "ck", 9L, arkaPlan = false)
        assertTrue(kapsam!!.contains("metrik yazma izni"))

        val sunucu = SaglikEsitleyici(k, Istemci { SunucuYaniti(400, """{"hata":"gecersiz_veri","ayrinti":"x"}""") }, depo)
            .esitle("https://x/functions/v1/cihaz", "ck", 9L, arkaPlan = false)
        assertTrue(sunucu!!.contains("400"))

        val ag = SaglikEsitleyici(k, Istemci { throw IOException("kesildi") }, depo)
            .esitle("https://x/functions/v1/cihaz", "ck", 9L, arkaPlan = false)
        assertTrue(ag!!.contains("ağ"))
        assertEquals(0L, depo.saglikSonBasariliMs)
    }

    @Test
    fun hicVeriYoksaGonderimYapilmaz() {
        val istemci = Istemci { SunucuYaniti(200, "{}") }
        val not = SaglikEsitleyici(kaynak { SaglikOkuma.Tamam(emptyList()) }, istemci, SahteDepo())
            .esitle("https://x/functions/v1/cihaz", "ck", 1L, arkaPlan = false)
        assertEquals("Gönderilecek adım/uyku verisi yok", not)
        assertTrue(istemci.govdeler.isEmpty())
    }
}
