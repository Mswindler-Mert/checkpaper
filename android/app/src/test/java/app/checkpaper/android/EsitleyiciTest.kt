package app.checkpaper.android

import java.io.IOException
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EsitleyiciTest {
    private val ig = "com.instagram.android"
    private val adres = "https://abc.supabase.co/functions/v1/cihaz"
    private val anahtar = "ck_0123abcd_" + "a".repeat(64)
    private val simdi = 1_800_000_000_000L

    private class SahteDepo : DurumDeposu {
        override var sonBasariliMs = 0L
        override var sonDenemeMs = 0L
        override var sonHata: String? = null
        override var sonrakiTaramaMs = 0L
    }

    private class SahteKaynak(val olaylar: List<OlayKaydi>) : OlayKaynagi {
        var istenen: Pair<Long, Long>? = null
        override fun olaylar(baslangicMs: Long, bitisMs: Long): List<OlayKaydi> {
            istenen = baslangicMs to bitisMs
            return olaylar
        }
    }

    private class SahteIstemci(val yanitla: (String) -> SunucuYaniti) : EsitlemeIstemcisi {
        val govdeler = ArrayList<String>()
        val anahtarlar = ArrayList<String>()
        override fun gonder(adres: String, anahtar: String, govde: String): SunucuYaniti {
            govdeler.add(govde)
            anahtarlar.add(anahtar)
            return yanitla(govde)
        }
    }

    private fun tamam() = SunucuYaniti(200, """{"surum":1}""")

    private fun acilisOlaylari(sayi: Int): List<OlayKaydi> =
        (0 until sayi).flatMap { i ->
            listOf(
                OlayKaydi(ig, "A", OlayTuru.ON_PLANA, simdi - 3_600_000L + i * 60_000L),
                OlayKaydi(ig, "A", OlayTuru.ARKA_PLANA, simdi - 3_600_000L + i * 60_000L + 20_000L),
            )
        }

    private fun satirSayisi(govde: String) = JSONObject(govde).getJSONArray("oturumlar").length()

    private fun esitleyici(kaynak: SahteKaynak, istemci: SahteIstemci, depo: SahteDepo, izin: Boolean = true) =
        Esitleyici(kaynak, istemci, depo) { izin }

    @Test
    fun basariliEsitlemeZamaniniYazarVeHatayiTemizler() {
        val depo = SahteDepo().apply { sonHata = "eski hata" }
        val istemci = SahteIstemci { tamam() }
        val sonuc = esitleyici(SahteKaynak(acilisOlaylari(2)), istemci, depo).esitle(adres, anahtar, simdi)

        assertEquals(EsitlemeSonucu.Basarili(2, 0), sonuc)
        assertEquals(simdi, depo.sonBasariliMs)
        assertEquals(simdi, depo.sonDenemeMs)
        assertNull(depo.sonHata)
        assertEquals(listOf(anahtar), istemci.anahtarlar)
    }

    @Test
    fun ilkEsitlemeSon36SaatiTarar() {
        val kaynak = SahteKaynak(emptyList())
        esitleyici(kaynak, SahteIstemci { tamam() }, SahteDepo()).esitle(adres, anahtar, simdi)
        assertEquals((simdi - Esitleyici.ILK_GERI_ALIS_MS) to simdi, kaynak.istenen)
    }

    @Test
    fun sonrakiEsitlemeSonBasariliyiIkiSaatOrtusturur() {
        val depo = SahteDepo().apply { sonBasariliMs = simdi - 600_000L }
        val kaynak = SahteKaynak(emptyList())
        esitleyici(kaynak, SahteIstemci { tamam() }, depo).esitle(adres, anahtar, simdi)
        assertEquals((simdi - 600_000L - Esitleyici.ORTUSME_MS) to simdi, kaynak.istenen)
    }

    @Test
    fun cokEskiBasariliEsitlemeUcGunlukPencereyleSinirlanir() {
        val depo = SahteDepo().apply { sonBasariliMs = simdi - 30L * 24 * 3_600_000L }
        val kaynak = SahteKaynak(emptyList())
        esitleyici(kaynak, SahteIstemci { tamam() }, depo).esitle(adres, anahtar, simdi)
        assertEquals((simdi - Esitleyici.EN_FAZLA_GERI_ALIS_MS) to simdi, kaynak.istenen)
    }

    @Test
    fun oturumYoksaYineDeBosIstekAtar() {
        val istemci = SahteIstemci { tamam() }
        val sonuc = esitleyici(SahteKaynak(emptyList()), istemci, SahteDepo()).esitle(adres, anahtar, simdi)
        assertEquals(EsitlemeSonucu.Basarili(0, 0), sonuc)
        assertEquals(1, istemci.govdeler.size)
        assertEquals(0, satirSayisi(istemci.govdeler.single()))
    }

    @Test
    fun izinYoksaIstekAtmazVeHataYazar() {
        val istemci = SahteIstemci { tamam() }
        val depo = SahteDepo()
        val sonuc = esitleyici(SahteKaynak(acilisOlaylari(1)), istemci, depo, izin = false)
            .esitle(adres, anahtar, simdi)
        assertTrue(sonuc is EsitlemeSonucu.Basarisiz)
        assertEquals("Kullanım erişimi izni verilmemiş", depo.sonHata)
        assertEquals(0, istemci.govdeler.size)
        assertEquals(0L, depo.sonBasariliMs)
    }

    @Test
    fun yetkisiz401DurdurupHataOzetiniYazar() {
        val depo = SahteDepo()
        val istemci = SahteIstemci { SunucuYaniti(401, """{"hata":"yetkisiz"}""") }
        val sonuc = esitleyici(SahteKaynak(acilisOlaylari(1)), istemci, depo).esitle(adres, anahtar, simdi)
        assertEquals(EsitlemeSonucu.Basarisiz("HTTP 401: yetkisiz"), sonuc)
        assertEquals("HTTP 401: yetkisiz", depo.sonHata)
        assertEquals(0L, depo.sonBasariliMs)
    }

    @Test
    fun sunucuHatasiVeAgHatasiBasariliZamaniIlerletmez() {
        val depo = SahteDepo().apply { sonBasariliMs = 42L }
        val sunucu = esitleyici(
            SahteKaynak(acilisOlaylari(1)),
            SahteIstemci { SunucuYaniti(500, """{"hata":"sunucu"}""") },
            depo,
        ).esitle(adres, anahtar, simdi)
        assertEquals(EsitlemeSonucu.Basarisiz("HTTP 500: sunucu"), sunucu)
        assertEquals(42L, depo.sonBasariliMs)

        val ag = esitleyici(
            SahteKaynak(acilisOlaylari(1)),
            SahteIstemci { throw IOException("baglanti yok") },
            depo,
        ).esitle(adres, anahtar, simdi)
        assertTrue(ag is EsitlemeSonucu.Basarisiz)
        assertTrue(depo.sonHata!!.startsWith("Ağ hatası"))
        assertEquals(42L, depo.sonBasariliMs)
    }

    @Test
    fun yuzdenFazlaOturumParcalanir() {
        val istemci = SahteIstemci { tamam() }
        val sonuc = esitleyici(SahteKaynak(acilisOlaylari(130)), istemci, SahteDepo()).esitle(adres, anahtar, simdi)
        assertEquals(EsitlemeSonucu.Basarili(130, 0), sonuc)
        assertEquals(listOf(100, 30), istemci.govdeler.map { satirSayisi(it) })
    }

    @Test
    fun reddedilenParcaTekTekDenenirVeYalnizcaBozukAtilir() {
        // 3 oturum; ikincinin başlangıcını taşıyan istekler 400 alır.
        val olaylar = acilisOlaylari(3)
        val bozukBaslangic = Payload.zamanMetni(simdi - 3_600_000L + 60_000L)
        val istemci = SahteIstemci { govde ->
            val dizi = JSONObject(govde).getJSONArray("oturumlar")
            val bozukVar = (0 until dizi.length()).any { dizi.getJSONObject(it).getString("baslangic") == bozukBaslangic }
            if (bozukVar) {
                SunucuYaniti(400, """{"hata":"gecersiz_veri","ayrinti":"Oturum bitis zamani gelecekte olamaz"}""")
            } else {
                tamam()
            }
        }
        val depo = SahteDepo()
        val sonuc = esitleyici(SahteKaynak(olaylar), istemci, depo).esitle(adres, anahtar, simdi)

        assertEquals(EsitlemeSonucu.Basarili(2, 1), sonuc)
        assertEquals(simdi, depo.sonBasariliMs)
        assertTrue(depo.sonHata!!.startsWith("1 oturum reddedildi"))
        // 1 toplu istek + 3 tek tek istek
        assertEquals(listOf(3, 1, 1, 1), istemci.govdeler.map { satirSayisi(it) })
    }

    @Test
    fun tekOturumluParcada400DogrudanReddedilirTekrarDenenmez() {
        val istemci = SahteIstemci { SunucuYaniti(400, """{"hata":"gecersiz_veri"}""") }
        val sonuc = esitleyici(SahteKaynak(acilisOlaylari(1)), istemci, SahteDepo()).esitle(adres, anahtar, simdi)
        assertEquals(EsitlemeSonucu.Basarili(0, 1), sonuc)
        assertEquals(1, istemci.govdeler.size)
    }

    private class SahteKuyruk : IsaretKuyrukDeposu {
        override var bekleyenIsaretlerJson: String? = null
    }

    private fun kuyruklu(kaynak: SahteKaynak, istemci: SahteIstemci, depo: SahteDepo, kuyruk: SahteKuyruk, izin: Boolean = true) =
        Esitleyici(kaynak, istemci, depo, kuyruk, { "2026-12-20" }, { izin })

    private fun kuyrugaYaz(kuyruk: SahteKuyruk) {
        IsaretKuyrugu.ekle(kuyruk, BekleyenIsaret("g1", "2026-12-20", 1.0, ""), "2026-12-20")
    }

    @Test
    fun esitlemeBekleyenIsaretleriDeBosaltir() {
        val kuyruk = SahteKuyruk().also { kuyrugaYaz(it) }
        val istemci = SahteIstemci { tamam() }
        val sonuc = kuyruklu(SahteKaynak(acilisOlaylari(1)), istemci, SahteDepo(), kuyruk).esitle(adres, anahtar, simdi)
        assertEquals(EsitlemeSonucu.Basarili(1, 0), sonuc)
        assertNull(kuyruk.bekleyenIsaretlerJson)
        assertTrue(istemci.govdeler.any { JSONObject(it).has("isaretler") })
    }

    @Test
    fun kullanimIzniYokkenBileKuyrukBosalir() {
        val kuyruk = SahteKuyruk().also { kuyrugaYaz(it) }
        val depo = SahteDepo()
        val sonuc = kuyruklu(SahteKaynak(emptyList()), SahteIstemci { tamam() }, depo, kuyruk, izin = false)
            .esitle(adres, anahtar, simdi)
        assertTrue(sonuc is EsitlemeSonucu.Basarisiz)
        assertNull(kuyruk.bekleyenIsaretlerJson)
    }

    @Test
    fun oturumGonderimiBasarisizkenKuyrukYineDenenirVeKorunur() {
        val kuyruk = SahteKuyruk().also { kuyrugaYaz(it) }
        val istemci = SahteIstemci { SunucuYaniti(503, "{}") }
        val sonuc = kuyruklu(SahteKaynak(acilisOlaylari(1)), istemci, SahteDepo(), kuyruk).esitle(adres, anahtar, simdi)
        assertTrue(sonuc is EsitlemeSonucu.Basarisiz)
        assertEquals(1, IsaretKuyrugu.oku(kuyruk.bekleyenIsaretlerJson).size)
    }

    @Test
    fun kuyruksuzEsitleyiciKuyrukDeposunaDokunmaz() {
        val istemci = SahteIstemci { tamam() }
        esitleyici(SahteKaynak(acilisOlaylari(1)), istemci, SahteDepo()).esitle(adres, anahtar, simdi)
        assertTrue(istemci.govdeler.none { JSONObject(it).has("isaretler") })
    }
}
