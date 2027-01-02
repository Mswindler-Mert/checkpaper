package app.checkpaper.android

import java.time.LocalDate
import java.time.ZoneId
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SehirHesabiTest {
    private val zone = ZoneId.of("Europe/Istanbul")
    private val bugun = LocalDate.of(2027, 1, 2) // cumartesi
    private val simdi = bugun.atTime(12, 0).atZone(zone).toInstant().toEpochMilli()

    private fun hedef(yon: String, sonuc: String, baslik: String = "H", metrik: String = "adim") = WidgetKarti(
        hedefId = baslik, baslik = baslik, degerMetni = "1", limitMetni = "2", birim = "adım", yon = yon,
        sonuc = sonuc, deger = 1.0, oran = 50, tamEsik = 2.0, metrik = metrik,
    )

    private fun ozet(
        kartlar: List<WidgetKarti> = emptyList(),
        gorev: GorevOzeti = GorevOzeti.BOS,
        gecmis: List<GecmisGunu> = emptyList(),
    ) = WidgetOzeti(bugun.toString(), 12, 1, "Haftalık Zincir", false, kartlar, 0L, gorevOzeti = gorev, gecmis = gecmis)

    private fun gorev(
        id: String,
        gun: LocalDate? = null,
        hafta: LocalDate? = null,
        sonTarihMs: Long? = null,
        yapildiMs: Long? = null,
    ) = Gorev(id, id, "", gun, hafta, sonTarihMs, 45, null, null, yapildiMs, 0L)

    @Test
    fun `limitler is sayilmaz, kalan is gorev ve hedeflerin toplamidir`() {
        val gorevler = GorevOzeti(1, 3, listOf(GorevSatiri("a", "A", false), GorevSatiri("b", "B", false)))
        val o = ozet(listOf(hedef("en_az", "tam"), hedef("en_az", "bronz"), hedef("en_cok", "tam")), gorevler)
        val isler = SehirHesabi.gunIsi(o)
        assertEquals(GunIsi(2, 5), isler)
        assertEquals("3 iş kaldı", SehirHesabi.kalanMetni(isler))
        assertEquals("Bugün 4 iş var", SehirHesabi.kalanMetni(GunIsi(0, 4)))
        assertEquals("Bugünlük bitti", SehirHesabi.kalanMetni(GunIsi(4, 4)))
        assertEquals("Bugün boş", SehirHesabi.kalanMetni(GunIsi(0, 0)))
    }

    @Test
    fun `siradaki is once geciken gorev, sonra bitmemis hedef`() {
        val gorevler = GorevOzeti(0, 1, listOf(GorevSatiri("a", "Rapor", true)))
        val hedefler = listOf(hedef("en_az", "tam", "Adım"), hedef("en_az", "yok", "Kitap"))
        assertEquals("Gecikti" to "Rapor", SehirHesabi.siradakiIs(ozet(hedefler, gorevler)))
        assertEquals("Sırada" to "Kitap", SehirHesabi.siradakiIs(ozet(hedefler)))
        assertEquals("Bugün" to "Hepsi bitti", SehirHesabi.siradakiIs(ozet(hedefler.take(1))))
    }

    @Test
    fun `yalniz elle isaretlenen hedef tek dokunusla biter`() {
        val elle = IsaretHedefi("1", "Kitap", "manuel", "gunluk", "en_az", "tik", 1.0, null, "")
        assertTrue(SehirHesabi.tekDokunuslaBiterMi(elle))
        assertFalse(SehirHesabi.tekDokunuslaBiterMi(elle.copy(bugunkuDeger = 1.0)))
        assertFalse(SehirHesabi.tekDokunuslaBiterMi(elle.copy(metrik = "adim")))
    }

    @Test
    fun `plan gorevleri sinavlari ve gecikenleri yerine koyar`() {
        val dersler = JSONArray()
            .put(JSONObject().put("ad", "Fizik").put("tur", "sinav").put("tarih", "2027-01-05T06:30:00Z"))
            .put(JSONObject().put("ad", "Proje").put("tur", "teslim").put("tarih", "2027-01-20T20:59:00Z"))
            .put(JSONObject().put("ad", "Eski").put("tur", "sinav").put("tarih", "2026-12-20T06:30:00Z"))
            .put(JSONObject().put("ad", "Tarihsiz").put("tur", "sinav").put("tarih", JSONObject.NULL))
        val plan = SehirHesabi.planla(
            listOf(
                gorev("bugun", gun = bugun),
                gorev("eski", gun = bugun.minusDays(3)),
                gorev("hafta", hafta = LocalDate.of(2026, 12, 28)),
                gorev("uzak", gun = bugun.plusDays(20)),
                gorev("belirsiz"),
                gorev("dun-biten", gun = bugun.minusDays(1), yapildiMs = simdi - 86_400_000L),
                gorev("bugun-biten", gun = bugun, yapildiMs = simdi - 1000L),
            ),
            dersler, bugun, simdi,
        )
        val yerler = plan.associate { it.baslik to it.yer }
        assertEquals("2027-01-05", yerler["Fizik"])
        assertEquals("09:30", plan.first { it.baslik == "Fizik" }.saat)
        assertEquals("sonra", yerler["Proje"])
        assertEquals("", plan.first { it.baslik == "Proje" }.saat)
        assertNull(yerler["Eski"])
        assertNull(yerler["Tarihsiz"])
        assertEquals("2027-01-02", yerler["bugun"])
        assertEquals("geciken", yerler["eski"])
        assertEquals("hafta", yerler["hafta"])
        assertEquals("sonra", yerler["uzak"])
        assertEquals("sonra", yerler["belirsiz"])
        assertNull(yerler["dun-biten"])
        assertTrue(plan.first { it.baslik == "bugun-biten" }.bitti)
        // Uzak teslim 14 günden sonra: Bugün ekranında yalnız yakın sınav çıkar.
        assertEquals(listOf("Fizik"), SehirHesabi.yaklasanlar(plan, bugun).map { it.baslik })
    }

    @Test
    fun `plan ve gecmis onbellekte korunur`() {
        val o = ozet(gecmis = listOf(GecmisGunu("2027-01-01", "tam"), GecmisGunu("2027-01-02", "yok")))
            .copy(plan = listOf(PlanSatiri("Fizik", "sinav", "2027-01-05", "2027-01-05", "09:30")))
        assertEquals(o, WidgetOzeti.jsondan(o.jsonMetni()))
    }

    @Test
    fun `gecmis izgarasi pazartesi baslar ve gelecegi bos birakir`() {
        val izgara = SehirHesabi.gecmisIzgarasi(
            listOf(GecmisGunu("2026-11-30", "bronz"), GecmisGunu("2027-01-02", "tam")), bugun,
        )
        assertEquals(35, izgara.size)
        assertEquals("bronz", izgara[0])
        assertEquals("tam", izgara[33])
        assertNull(izgara[34])
        assertEquals("Son 5 haftada 2 ışıklı gün, 1 tanesi tam", SehirHesabi.gecmisMetni(izgara))
    }

    @Test
    fun `bugunun binasinda her pencere bir is`() {
        val hedefler = listOf(hedef("en_az", "tam", "A"), hedef("en_az", "yok", "B"), hedef("en_az", "yok", "C"))
        val sehir = SehirHesabi.haftaSehri(ozet(hedefler, gecmis = listOf(GecmisGunu("2027-01-01", "bronz"))), bugun)
        assertEquals(7, sehir.size)
        assertEquals(3 to 1, sehir.last().pencere to sehir.last().yanan)
        assertEquals("Ct", sehir.last().harf)
        assertEquals(6 to 3, sehir[5].pencere to sehir[5].yanan)
        assertEquals(0, sehir[0].pencere)
    }

    @Test
    fun `gorev saati ayardaki saat dilimiyle yazilir ve saatsiz bos kalir`() {
        fun saat(an: String, dilim: String) =
            SehirHesabi.gorevSaati(java.time.Instant.parse(an).toEpochMilli(), dilim)
        assertEquals("14:00", saat("2027-01-02T13:00:00Z", "Europe/Berlin"))
        assertEquals("", saat("2027-01-02T22:59:00Z", "Europe/Berlin"))
        assertEquals("", saat("2027-01-01T23:00:00Z", "Europe/Berlin"))
    }
}
