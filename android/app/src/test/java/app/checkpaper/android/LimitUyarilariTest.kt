package app.checkpaper.android

import java.io.IOException
import java.time.Instant
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LimitUyarilariTest {
    private class SahteGecmis : UyariGecmisi {
        val kayit = LinkedHashSet<String>()
        override fun gonderildiMi(anahtar: String) = anahtar in kayit
        override fun isaretle(anahtarlar: Collection<String>) {
            kayit.addAll(anahtarlar)
        }
        override fun gunuDegistir(gun: String) {
            kayit.retainAll { it.startsWith("$gun|") }
        }
    }

    private class SahteDurum : UyariDurumDeposu {
        override var sonHedefCekmeMs = 0L
        override var hedefAdayiVar = true
    }

    private class SahteKaynak(var yanit: () -> SunucuYaniti) : HedefKaynagi {
        val adresler = ArrayList<String>()
        override fun cek(adres: String, anahtar: String): SunucuYaniti {
            adresler.add(adres)
            return yanit()
        }
    }

    private val simdi = Instant.parse("2026-12-14T21:00:00Z").toEpochMilli() // mantıksal gün 2026-12-14

    private fun zarf(oturumDk: Int, limit: Int = 60): String {
        val veri = JSONObject(
            """
            {"ayarlar":{"gun_baslangici":"04:00","uyanik_baslangic":"08:00","uyanik_bitis":"24:00",
              "gece_baslangici":"23:00","saat_dilimi":"Europe/Istanbul"},
             "goals":[{"id":"g1","baslik":"Sosyal medya","metrik":"sosyal_dk","periyot":"gunluk","yon":"en_cok",
               "sira":1,"arkaplanda_goster":true,"bitis_tarihi":null}],
             "goal_versions":[{"goal_id":"g1","gecerli_baslangic":"2026-12-01","tam_esik":$limit,
               "bronz_esik":90,"aktif_gunler":[1,2,3,4,5,6,7]}],
             "manual_marks":[],"daily_metrics":[],
             "sessions":[{"kategori":"sosyal","uygulama":"com.instagram.android",
               "baslangic":"2026-12-14T05:00:00+00:00",
               "bitis":"2026-12-14T${"%02d".format(5 + oturumDk / 60)}:${"%02d".format(oturumDk % 60)}:00+00:00"}]}
            """.trimIndent(),
        )
        return JSONObject().put("surum", 1).put("sunucuZamani", "x").put("veri", veri).toString()
    }

    private class Gosterilenler(var basarili: Boolean = true) : UyariGosterici {
        val liste = ArrayList<Uyari>()
        override fun goster(uyari: Uyari): Boolean {
            liste.add(uyari)
            return basarili
        }
    }

    private fun calistir(
        kaynak: SahteKaynak,
        gecmis: SahteGecmis = SahteGecmis(),
        durum: SahteDurum = SahteDurum(),
        gosterici: Gosterilenler = Gosterilenler(),
    ): String = LimitUyarilari(kaynak, gecmis, durum, gosterici)
        .calistir("https://abc.supabase.co/functions/v1/cihaz", "ck_x", simdi)

    @Test
    fun yuzde80deBirKezBildirir() {
        val kaynak = SahteKaynak { SunucuYaniti(200, zarf(50)) }
        val gecmis = SahteGecmis()
        val gosterici = Gosterilenler()

        calistir(kaynak, gecmis, gosterici = gosterici)
        assertEquals(1, gosterici.liste.size)
        assertEquals(UyariEsigi.YUZDE80, gosterici.liste[0].esik)
        assertEquals("https://abc.supabase.co/functions/v1/arkaplan", kaynak.adresler[0])

        // 15 dakika sonra aynı durum: yeni bildirim yok.
        calistir(kaynak, gecmis, gosterici = gosterici)
        assertEquals(1, gosterici.liste.size)
    }

    @Test
    fun asimdaAyriBirBildirimGelirAmaHerEsikGundeBirKez() {
        val gecmis = SahteGecmis()
        val gosterici = Gosterilenler()
        calistir(SahteKaynak { SunucuYaniti(200, zarf(50)) }, gecmis, gosterici = gosterici)
        calistir(SahteKaynak { SunucuYaniti(200, zarf(70)) }, gecmis, gosterici = gosterici)
        calistir(SahteKaynak { SunucuYaniti(200, zarf(80)) }, gecmis, gosterici = gosterici)

        assertEquals(listOf(UyariEsigi.YUZDE80, UyariEsigi.ASIM), gosterici.liste.map { it.esik })
    }

    @Test
    fun yuzde80iAtlayipDogrudanAsimaCikarsaTekBildirimGelir() {
        val gecmis = SahteGecmis()
        val gosterici = Gosterilenler()
        calistir(SahteKaynak { SunucuYaniti(200, zarf(75)) }, gecmis, gosterici = gosterici)
        calistir(SahteKaynak { SunucuYaniti(200, zarf(76)) }, gecmis, gosterici = gosterici)

        assertEquals(listOf(UyariEsigi.ASIM), gosterici.liste.map { it.esik })
        assertTrue(gecmis.gonderildiMi("2026-12-14|g1|80"))
        assertTrue(gecmis.gonderildiMi("2026-12-14|g1|asim"))
    }

    @Test
    fun limitinAltindaBildirimYok() {
        val gosterici = Gosterilenler()
        val not = calistir(SahteKaynak { SunucuYaniti(200, zarf(30)) }, gosterici = gosterici)
        assertTrue(gosterici.liste.isEmpty())
        assertTrue(not.contains("yeni uyarı yok"))
    }

    @Test
    fun bildirimGosterilemezseEsikGonderilmisSayilmazVeSonrakiDenemedeTekrarlanir() {
        val gecmis = SahteGecmis()
        val kapali = Gosterilenler(basarili = false)
        val not = calistir(SahteKaynak { SunucuYaniti(200, zarf(50)) }, gecmis, gosterici = kapali)
        assertTrue(not.contains("gösterilemedi"))
        assertFalse(gecmis.gonderildiMi("2026-12-14|g1|80"))

        val acik = Gosterilenler()
        calistir(SahteKaynak { SunucuYaniti(200, zarf(50)) }, gecmis, gosterici = acik)
        assertEquals(1, acik.liste.size)
    }

    @Test
    fun ertesiGunKayitTemizlenirVeYenidenBildirilir() {
        val gecmis = SahteGecmis()
        gecmis.isaretle(listOf("2026-12-13|g1|80", "2026-12-13|g1|asim"))
        val gosterici = Gosterilenler()
        calistir(SahteKaynak { SunucuYaniti(200, zarf(50)) }, gecmis, gosterici = gosterici)
        assertEquals(1, gosterici.liste.size)
        assertFalse(gecmis.kayit.any { it.startsWith("2026-12-13") })
    }

    @Test
    fun sunucuHatalariIstisnaFirlatmazNotOlurVeBildirimGelmez() {
        val gosterici = Gosterilenler()
        val n401 = calistir(SahteKaynak { SunucuYaniti(401, """{"hata":"yetkisiz"}""") }, gosterici = gosterici)
        assertTrue(n401.contains("401"))
        val n500 = calistir(SahteKaynak { SunucuYaniti(500, "{}") }, gosterici = gosterici)
        assertTrue(n500.contains("500"))
        val bozuk = calistir(SahteKaynak { SunucuYaniti(200, "bu json degil") }, gosterici = gosterici)
        assertTrue(bozuk.contains("beklenmeyen"))
        val ag = calistir(SahteKaynak { throw IOException("kesildi") }, gosterici = gosterici)
        assertTrue(ag.contains("ağ"))
        assertTrue(gosterici.liste.isEmpty())
    }

    @Test
    fun hedefYoksaSaatteBirKereBakilir() {
        val bos = JSONObject(zarf(10)).also { it.getJSONObject("veri").put("goals", org.json.JSONArray()) }
        val kaynak = SahteKaynak { SunucuYaniti(200, bos.toString()) }
        val durum = SahteDurum()
        val adres = "https://abc.supabase.co/functions/v1/cihaz"

        LimitUyarilari(kaynak, SahteGecmis(), durum, Gosterilenler()).calistir(adres, "ck_x", simdi)
        assertFalse(durum.hedefAdayiVar)
        assertEquals(1, kaynak.adresler.size)

        // 15 dk sonra: sınırlı hedef yok, yeniden çekilmez.
        LimitUyarilari(kaynak, SahteGecmis(), durum, Gosterilenler())
            .calistir(adres, "ck_x", simdi + 15 * 60_000L)
        assertEquals(1, kaynak.adresler.size)

        // 1 saat sonra tekrar bakılır.
        LimitUyarilari(kaynak, SahteGecmis(), durum, Gosterilenler())
            .calistir(adres, "ck_x", simdi + 61 * 60_000L)
        assertEquals(2, kaynak.adresler.size)
    }

    @Test
    fun uyariKarariAnahtarBicimi() {
        assertEquals("2026-12-14|g1|asim", UyariKarari.anahtar("2026-12-14", "g1", UyariEsigi.ASIM))
        assertEquals("2026-12-14|g1|80", UyariKarari.anahtar("2026-12-14", "g1", UyariEsigi.YUZDE80))
    }

    @Test
    fun bildirimMetniAsimiYukariYuvarlar() {
        val metin = UyariMetni.olustur(Uyari("g1", "Sosyal", UyariEsigi.ASIM, 60.4, 60.0))
        assertEquals("Limiti aştın: 61 / 60 dk", metin)
        val yuzde = UyariMetni.olustur(Uyari("g1", "Sosyal", UyariEsigi.YUZDE80, 48.9, 60.0))
        assertEquals("Limitin %80'ine ulaştın: 48 / 60 dk", yuzde)
    }
}
