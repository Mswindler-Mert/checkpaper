package app.checkpaper.android

import java.io.IOException
import java.time.Instant
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * 15 dakikada bir eşitlenen telefonun benzetimi: olay kaynağı yalnızca istenen pencereyi verir, sahte bulut
 * satırları kimliğe göre günceller (upsert). Açılış sayısı buluttaki satır sayısıdır (`core/acilis.ts`).
 */
class UzunOturumTest {
    private val ig = "com.instagram.android"
    private val yt = "com.google.android.youtube"
    private val gun = 1_800_000_000_000L

    private fun saat(s: Int, dk: Int = 0): Long = gun + (s * 60L + dk) * DAKIKA

    private fun on(sinif: String, ms: Long, paket: String = ig) = OlayKaydi(paket, sinif, OlayTuru.ON_PLANA, ms)
    private fun arka(sinif: String, ms: Long, paket: String = ig) = OlayKaydi(paket, sinif, OlayTuru.ARKA_PLANA, ms)

    private class SahteDepo : DurumDeposu {
        override var sonBasariliMs = 0L
        override var sonDenemeMs = 0L
        override var sonHata: String? = null
        override var sonrakiTaramaMs = 0L
    }

    private data class Satir(val uygulama: String, val baslangicMs: Long, val bitisMs: Long)

    private inner class Telefon(private val olaylar: List<OlayKaydi>) : OlayKaynagi, EsitlemeIstemcisi {
        val depo = SahteDepo()
        val bulut = LinkedHashMap<String, Satir>()
        var agVar = true
        var sonPencere = 0L to 0L

        override fun olaylar(baslangicMs: Long, bitisMs: Long): List<OlayKaydi> {
            sonPencere = baslangicMs to bitisMs
            return olaylar.filter { it.zamanMs in baslangicMs until bitisMs }
        }

        override fun gonder(adres: String, anahtar: String, govde: String): SunucuYaniti {
            if (!agVar) throw IOException("baglanti yok")
            val dizi = JSONObject(govde).getJSONArray("oturumlar")
            for (i in 0 until dizi.length()) {
                val o = dizi.getJSONObject(i)
                bulut[o.getString("id")] = Satir(
                    o.getString("uygulama"),
                    Instant.parse(o.getString("baslangic")).toEpochMilli(),
                    Instant.parse(o.getString("bitis")).toEpochMilli(),
                )
            }
            return SunucuYaniti(200, """{"surum":1}""")
        }

        fun esitle(ms: Long) = Esitleyici(this, this, depo) { true }.esitle("https://ornek", "ck_test", ms)

        fun esitleArasi(basMs: Long, bitMs: Long) {
            for (ms in basMs..bitMs step 15 * DAKIKA) esitle(ms)
        }

        fun satirlar() = bulut.values.sortedWith(compareBy({ it.baslangicMs }, { it.uygulama }))
    }

    @Test
    fun doksanDakikalikOturumTekSatirdir() {
        val telefon = Telefon(listOf(on("A", saat(10)), arka("A", saat(11, 30))))
        telefon.esitleArasi(saat(9, 50), saat(16))
        assertEquals(listOf(Satir(ig, saat(10), saat(11, 30))), telefon.satirlar())
    }

    @Test
    fun ucBucukSaatlikTekEkranSonunaKadarUzar() {
        val telefon = Telefon(listOf(on("A", saat(10)), arka("A", saat(13, 30))))
        telefon.esitleArasi(saat(9, 50), saat(12, 50))
        // Oturum sürerken de her eşitlemede uzar.
        assertEquals(listOf(Satir(ig, saat(10), saat(12, 50))), telefon.satirlar())
        telefon.esitleArasi(saat(13, 5), saat(18))
        assertEquals(listOf(Satir(ig, saat(10), saat(13, 30))), telefon.satirlar())
    }

    @Test
    fun ekranDegisimliUcBucukSaatTekAcilistir() {
        val telefon = Telefon(
            listOf(
                on("A", saat(10)),
                arka("A", saat(11)),
                on("B", saat(11) + 500),
                arka("B", saat(12, 40)),
                on("A", saat(12, 40) + 500),
                arka("A", saat(13, 30)),
            ),
        )
        telefon.esitleArasi(saat(9, 50), saat(18))
        assertEquals(listOf(Satir(ig, saat(10), saat(13, 30))), telefon.satirlar())
    }

    @Test
    fun kapanmisOturumTaramaSinirindaBolunmez() {
        // 40 dk'lık, çoktan kapanmış oturum: tarama sınırı ekran değişiminden önceye denk gelince yeni satır çıkmamalı.
        val telefon = Telefon(
            listOf(
                on("A", saat(10)),
                arka("A", saat(10, 30)),
                on("B", saat(10, 30) + 500),
                arka("B", saat(10, 40)),
            ),
        )
        telefon.esitleArasi(saat(9, 50), saat(16))
        assertEquals(listOf(Satir(ig, saat(10), saat(10, 40))), telefon.satirlar())
    }

    @Test
    fun taramaSiniriOrtusenBaskaUygulamayiDaBolmez() {
        // Bölünmüş ekran: YouTube'un başına dönen sınır, daha önce açılmış Instagram oturumunu da içine almalı.
        val telefon = Telefon(
            listOf(
                on("A", saat(9)),
                on("Y", saat(10), yt),
                on("B", saat(10, 20)),
                arka("A", saat(10, 21)),
                arka("B", saat(10, 30)),
                arka("Y", saat(13, 30), yt),
            ),
        )
        telefon.esitleArasi(saat(8, 50), saat(18))
        assertEquals(
            listOf(Satir(ig, saat(9), saat(10, 30)), Satir(yt, saat(10), saat(13, 30))),
            telefon.satirlar(),
        )
    }

    @Test
    fun ekranKapanincaUzunOturumBiterVeSonrakiYeniAcilistir() {
        val telefon = Telefon(
            listOf(
                on("A", saat(10)),
                OlayKaydi("", "", OlayTuru.EKRAN_KAPANDI, saat(13)),
                on("A", saat(13, 20)),
                arka("A", saat(13, 25)),
            ),
        )
        telefon.esitleArasi(saat(9, 50), saat(18))
        assertEquals(
            listOf(Satir(ig, saat(10), saat(13)), Satir(ig, saat(13, 20), saat(13, 25))),
            telefon.satirlar(),
        )
    }

    @Test
    fun basarisizEsitlemelerdenSonraOturumKaldigiYerdenUzar() {
        val telefon = Telefon(
            listOf(on("A", saat(10)), arka("A", saat(12)), on("B", saat(12) + 500), arka("B", saat(13, 30))),
        )
        telefon.esitleArasi(saat(9, 50), saat(12, 20))
        val tarama = telefon.depo.sonrakiTaramaMs

        telefon.agVar = false
        telefon.esitleArasi(saat(12, 35), saat(15, 20))
        assertEquals(tarama, telefon.depo.sonrakiTaramaMs)

        telefon.agVar = true
        telefon.esitleArasi(saat(15, 35), saat(18))
        assertEquals(listOf(Satir(ig, saat(10), saat(13, 30))), telefon.satirlar())
    }

    @Test
    fun altiSaatSiniriUzunTaramadaDaKorunur() {
        val telefon = Telefon(
            listOf(on("A", saat(8)), arka("A", saat(15)), on("B", saat(15) + 500), arka("B", saat(17))),
        )
        telefon.esitleArasi(saat(7, 50), saat(22))
        val satir = telefon.satirlar().single()
        assertEquals(saat(8), satir.baslangicMs)
        assertEquals(OturumToplayici.EN_FAZLA_SURE_MS, satir.bitisMs - satir.baslangicMs)
    }

    @Test
    fun oturumYokkenTaramaYineIkiSaatOrtusur() {
        val telefon = Telefon(emptyList())
        telefon.esitle(saat(10))
        telefon.esitle(saat(10, 15))
        assertEquals((saat(10) - Esitleyici.ORTUSME_MS) to saat(10, 15), telefon.sonPencere)
    }

    @Test
    fun taramaUcGundenGeriyeGitmez() {
        val telefon = Telefon(listOf(on("A", saat(10))))
        telefon.esitle(saat(10, 5))
        telefon.esitle(saat(10) + 5 * 24 * 60 * DAKIKA)
        assertEquals(telefon.sonPencere.second - Esitleyici.EN_FAZLA_GERI_ALIS_MS, telefon.sonPencere.first)
    }

    @Test
    fun eslestirmeDegisinceEskiTaramaBaslangiciKullanilmaz() {
        val telefon = Telefon(listOf(on("A", saat(10))))
        telefon.esitleArasi(saat(10, 5), saat(13, 5))
        assertEquals(saat(10), telefon.depo.sonrakiTaramaMs)

        telefon.depo.eslesmeDurumunuSifirla()
        assertEquals(0L, telefon.depo.sonrakiTaramaMs)
        assertEquals(0L, telefon.depo.sonBasariliMs)

        // Yeni anahtar yeni cihaz satırıdır: ilk eşitleme son 36 saati baştan gönderir.
        telefon.bulut.clear()
        telefon.esitle(saat(13, 20))
        assertEquals((saat(13, 20) - Esitleyici.ILK_GERI_ALIS_MS) to saat(13, 20), telefon.sonPencere)
        assertEquals(listOf(Satir(ig, saat(10), saat(13, 20))), telefon.satirlar())
        assertTrue(telefon.depo.sonHata == null)
    }

    private companion object {
        const val DAKIKA = 60_000L
    }
}
