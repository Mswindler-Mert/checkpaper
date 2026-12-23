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
}
