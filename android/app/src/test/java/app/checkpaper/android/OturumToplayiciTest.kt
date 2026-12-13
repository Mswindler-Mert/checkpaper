package app.checkpaper.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class OturumToplayiciTest {
    private val ig = "com.instagram.android"
    private val yt = "com.google.android.youtube"

    private fun on(paket: String, sinif: String, saniye: Long) =
        OlayKaydi(paket, sinif, OlayTuru.ON_PLANA, saniye * 1000)

    private fun arka(paket: String, sinif: String, saniye: Long) =
        OlayKaydi(paket, sinif, OlayTuru.ARKA_PLANA, saniye * 1000)

    @Test
    fun tekOturum() {
        val sonuc = OturumToplayici.topla(listOf(on(ig, "A", 100), arka(ig, "A", 160)), 1_000_000L)
        assertEquals(listOf(Oturum(ig, "sosyal", 100_000L, 160_000L)), sonuc)
    }

    @Test
    fun youtubeDigerKategorisindeGider() {
        val sonuc = OturumToplayici.topla(listOf(on(yt, "A", 0), arka(yt, "A", 60)), 1_000_000L)
        assertEquals("diger", sonuc.single().kategori)
    }

    @Test
    fun izlenmeyenUygulamaAtilir() {
        val sonuc = OturumToplayici.topla(
            listOf(on("com.ornek.bankasi", "A", 0), arka("com.ornek.bankasi", "A", 60)),
            1_000_000L,
        )
        assertTrue(sonuc.isEmpty())
    }

    @Test
    fun ayniUygulamaninIkiEtkinligiTekOturumdur() {
        // A öne geçer, B de açılır (A hâlâ açık), A kapanır, B kapanır: tek oturum 10..80 sn.
        val sonuc = OturumToplayici.topla(
            listOf(on(ig, "A", 10), on(ig, "B", 30), arka(ig, "A", 50), arka(ig, "B", 80)),
            1_000_000L,
        )
        assertEquals(1, sonuc.size)
        assertEquals(10_000L, sonuc.single().baslangicMs)
        assertEquals(80_000L, sonuc.single().bitisMs)
    }

    @Test
    fun etkinlikGecisindekiKisaBoslukBirlesir() {
        // A 10..50, B 52..90 (2 sn boşluk): "yeni açılış" sayılmaz.
        val sonuc = OturumToplayici.topla(
            listOf(on(ig, "A", 10), arka(ig, "A", 50), on(ig, "B", 52), arka(ig, "B", 90)),
            1_000_000L,
        )
        assertEquals(listOf(Oturum(ig, "sosyal", 10_000L, 90_000L)), sonuc)
    }

    @Test
    fun uzunBoslukIkiAyriAcilistir() {
        val sonuc = OturumToplayici.topla(
            listOf(on(ig, "A", 10), arka(ig, "A", 50), on(ig, "A", 60), arka(ig, "A", 90)),
            1_000_000L,
        )
        assertEquals(2, sonuc.size)
        assertEquals(10_000L, sonuc[0].baslangicMs)
        assertEquals(60_000L, sonuc[1].baslangicMs)
    }

    @Test
    fun besSaniyelikBoslukHalaBirlesir() {
        val sonuc = OturumToplayici.topla(
            listOf(on(ig, "A", 10), arka(ig, "A", 50), on(ig, "A", 55), arka(ig, "A", 90)),
            1_000_000L,
        )
        assertEquals(1, sonuc.size)
    }

    @Test
    fun ekranKapaninnaAcikOturumuBitirir() {
        val sonuc = OturumToplayici.topla(
            listOf(on(ig, "A", 10), OlayKaydi("", "", OlayTuru.EKRAN_KAPANDI, 70_000L)),
            1_000_000L,
        )
        assertEquals(70_000L, sonuc.single().bitisMs)
    }

    @Test
    fun cihazKapanisiAcikOturumuBitirir() {
        val sonuc = OturumToplayici.topla(
            listOf(on(ig, "A", 10), OlayKaydi("", "", OlayTuru.CIHAZ_KAPANDI, 40_000L)),
            1_000_000L,
        )
        assertEquals(40_000L, sonuc.single().bitisMs)
    }

    @Test
    fun suren_oturumSimdidaKapanir() {
        val sonuc = OturumToplayici.topla(listOf(on(ig, "A", 100)), 200_000L)
        assertEquals(Oturum(ig, "sosyal", 100_000L, 200_000L), sonuc.single())
    }

    @Test
    fun yetimArkaPlanOlayiYoksayilir() {
        val sonuc = OturumToplayici.topla(
            listOf(arka(ig, "A", 5), on(ig, "A", 10), arka(ig, "A", 40)),
            1_000_000L,
        )
        assertEquals(listOf(Oturum(ig, "sosyal", 10_000L, 40_000L)), sonuc)
    }

    @Test
    fun birSaniyedenKisaOturumAtilir() {
        val sonuc = OturumToplayici.topla(
            listOf(OlayKaydi(ig, "A", OlayTuru.ON_PLANA, 10_000L), OlayKaydi(ig, "A", OlayTuru.ARKA_PLANA, 10_900L)),
            1_000_000L,
        )
        assertTrue(sonuc.isEmpty())
    }

    @Test
    fun cokUzunOturumSinirlanir() {
        val sekizSaat = 8L * 60 * 60
        val sonuc = OturumToplayici.topla(listOf(on(ig, "A", 0), arka(ig, "A", sekizSaat)), 1_000_000_000L)
        assertEquals(OturumToplayici.EN_FAZLA_SURE_MS, sonuc.single().bitisMs - sonuc.single().baslangicMs)
    }

    @Test
    fun siralanmamisOlaylarSiralanir() {
        val sonuc = OturumToplayici.topla(listOf(arka(ig, "A", 50), on(ig, "A", 10)), 1_000_000L)
        assertEquals(listOf(Oturum(ig, "sosyal", 10_000L, 50_000L)), sonuc)
    }

    @Test
    fun farkliUygulamalarBaslangicSirasiylaDoner() {
        val sonuc = OturumToplayici.topla(
            listOf(on(yt, "Y", 100), arka(yt, "Y", 200), on(ig, "A", 10), arka(ig, "A", 50)),
            1_000_000L,
        )
        assertEquals(listOf(ig, yt), sonuc.map { it.paket })
    }
}
