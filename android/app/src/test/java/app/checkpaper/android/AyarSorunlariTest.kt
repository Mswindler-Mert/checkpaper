package app.checkpaper.android

import org.junit.Assert.assertEquals
import org.junit.Test

class AyarSorunlariTest {
    private val saglam = AyarDurumu(
        eslesmis = true,
        kullanimIzni = true,
        saglikAcik = true,
        saglikKullanilabilir = true,
        saglikIzni = true,
        hatirlatmaAcik = true,
        bildirimIzni = true,
        sonHata = null,
    )

    @Test
    fun `her sey yerindeyse sorun yok`() {
        assertEquals(emptyList<AyarSorunu>(), AyarSorunlari.bul(saglam))
        assertEquals("Sorun yok", AyarSorunlari.baslik(0))
    }

    @Test
    fun `kapali ozelligin eksik izni sorun sayilmaz`() {
        val d = saglam.copy(saglikAcik = false, saglikIzni = false, hatirlatmaAcik = false, bildirimIzni = false)
        assertEquals(emptyList<AyarSorunu>(), AyarSorunlari.bul(d))
    }

    @Test
    fun `saglik cevabi gelmeden sorun gosterilmez`() {
        val d = saglam.copy(saglikKullanilabilir = null, saglikIzni = false)
        assertEquals(emptyList<AyarSorunu>(), AyarSorunlari.bul(d))
        assertEquals(listOf(AyarSorunu.SAGLIK_IZNI), AyarSorunlari.bul(d.copy(saglikKullanilabilir = true)))
        assertEquals(listOf(AyarSorunu.SAGLIK_YOK), AyarSorunlari.bul(d.copy(saglikKullanilabilir = false)))
    }

    @Test
    fun `bagli degilken eski gonderim hatasi gosterilmez`() {
        val d = saglam.copy(sonHata = "zaman aşımı")
        assertEquals(listOf(AyarSorunu.GONDERIM), AyarSorunlari.bul(d))
        assertEquals(listOf(AyarSorunu.BAGLANTI), AyarSorunlari.bul(d.copy(eslesmis = false)))
    }
}
