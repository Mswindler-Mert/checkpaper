package app.checkpaper.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PanoYerlesimiTest {
    @Test
    fun telefondaTekSutun() {
        val p = PanoYerlesimi.hesapla(412, 412)
        assertFalse(p.ikiSutunluMu)
        assertFalse(p.hedefKartlariCiftliMi)
        assertEquals(16, p.yatayBoslukDp)
    }

    @Test
    fun esikSiniriTablettirVeAgirliklarBire() {
        assertFalse(PanoYerlesimi.hesapla(599).ikiSutunluMu)
        val p = PanoYerlesimi.hesapla(600)
        assertTrue(p.ikiSutunluMu)
        assertFalse(p.hedefKartlariCiftliMi)
        assertEquals(1f, p.solAgirlik + p.sagAgirlik, 0.001f)
    }

    @Test
    fun genisTabletteHedefKartlariCiftlenir() {
        val yatay = PanoYerlesimi.hesapla(1000, 800)
        assertTrue(yatay.ikiSutunluMu)
        assertTrue(yatay.hedefKartlariCiftliMi)
        assertEquals(1f, yatay.solAgirlik + yatay.sagAgirlik, 0.001f)
        // 840..959 dp genişlik ama dar ekran (ör. katlanır pencere): çiftleme yok.
        assertFalse(PanoYerlesimi.hesapla(900, 400).hedefKartlariCiftliMi)
    }

    @Test
    fun negatifGenislikTelefonSayilir() {
        assertFalse(PanoYerlesimi.hesapla(-5, -5).ikiSutunluMu)
    }

    @Test
    fun ciftliSatirlarTekElemandaIkinciyiNullBirakir() {
        assertTrue(PanoYerlesimi.ciftliSatirlar(emptyList<Int>()).isEmpty())
        val s = PanoYerlesimi.ciftliSatirlar(listOf(1, 2, 3))
        assertEquals(listOf(1 to 2, 3 to null), s)
        assertNull(s[1].second)
    }

    @Test
    fun widgetGorevPlaniBoyutVeGorevSayisinaGoreKararVerir() {
        // Küçük genişlikte yüksek olsa bile görev bölümü açılmaz.
        assertFalse(PanoYerlesimi.widgetGorevPlani(150, 260, acikGorevSayisi = 3, toplamGorevSayisi = 5).goster)
        // 4×2 yükseklikte (< 200dp) ya da yükseklik bilinmiyorken (0) açılmaz.
        assertFalse(PanoYerlesimi.widgetGorevPlani(300, 140, acikGorevSayisi = 3, toplamGorevSayisi = 5).goster)
        assertFalse(PanoYerlesimi.widgetGorevPlani(300, 199, acikGorevSayisi = 3, toplamGorevSayisi = 5).goster)
        assertFalse(PanoYerlesimi.widgetGorevPlani(300, 0, acikGorevSayisi = 3, toplamGorevSayisi = 5).goster)
        // Görev yoksa yeterince yüksek olsa da açılmaz.
        assertFalse(PanoYerlesimi.widgetGorevPlani(300, 240, acikGorevSayisi = 0, toplamGorevSayisi = 0).goster)

        // Yeterince yüksekte: en çok 3 satır, fazlası "+N daha".
        val ucGorev = PanoYerlesimi.widgetGorevPlani(300, 200, acikGorevSayisi = 3, toplamGorevSayisi = 5)
        assertEquals(WidgetGorevPlani(goster = true, gosterilenSatir = 3, fazlaSatir = 0), ucGorev)

        val besAcik = PanoYerlesimi.widgetGorevPlani(300, 240, acikGorevSayisi = 5, toplamGorevSayisi = 7)
        assertEquals(WidgetGorevPlani(goster = true, gosterilenSatir = 3, fazlaSatir = 2), besAcik)

        val hepsiBiten = PanoYerlesimi.widgetGorevPlani(300, 240, acikGorevSayisi = 0, toplamGorevSayisi = 2)
        assertEquals(WidgetGorevPlani(goster = true, gosterilenSatir = 0, fazlaSatir = 0), hepsiBiten)
    }
}
