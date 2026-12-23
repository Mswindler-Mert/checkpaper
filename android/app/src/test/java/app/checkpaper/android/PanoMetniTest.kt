package app.checkpaper.android

import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** `PanoMetni` için saf JVM birim testleri (Android sınıfı gerektirmez). */
class PanoMetniTest {
    private fun kart(
        baslik: String = "Adım",
        degerMetni: String = "5.000",
        limitMetni: String = "10.000",
        birim: String = "adım",
        yon: String = "en_az",
        sonuc: String = "yok",
        deger: Double? = 5_000.0,
        tamEsik: Double = 10_000.0,
    ) = WidgetKarti(
        hedefId = baslik,
        baslik = baslik,
        degerMetni = degerMetni,
        limitMetni = limitMetni,
        birim = birim,
        yon = yon,
        sonuc = sonuc,
        deger = deger,
        oran = 0,
        tamEsik = tamEsik,
    )

    @Test
    fun selamSaateGore() {
        assertEquals("İyi geceler", PanoMetni.selam(0))
        assertEquals("İyi geceler", PanoMetni.selam(4))
        assertEquals("Günaydın", PanoMetni.selam(5))
        assertEquals("Günaydın", PanoMetni.selam(11))
        assertEquals("İyi günler", PanoMetni.selam(12))
        assertEquals("İyi günler", PanoMetni.selam(17))
        assertEquals("İyi akşamlar", PanoMetni.selam(18))
        assertEquals("İyi akşamlar", PanoMetni.selam(23))
    }

    @Test
    fun saatVeTarihBicimi() {
        assertEquals("08:05", PanoMetni.saatMetni(8, 5))
        assertEquals("23:59", PanoMetni.saatMetni(23, 59))
        assertEquals("17 Aralık Perşembe", PanoMetni.tarihMetni(LocalDate.of(2026, 12, 17)))
        assertEquals("5 Ocak Pazartesi", PanoMetni.tarihMetni(LocalDate.of(2026, 1, 5)))
    }

    @Test
    fun odakEtiketleri() {
        assertEquals("BUGÜN", PanoMetni.odakEtiketi("tamam"))
        assertEquals("DİKKAT", PanoMetni.odakEtiketi("yetismez"))
        assertEquals("ŞİMDİ", PanoMetni.odakEtiketi("geride"))
        assertEquals("ŞİMDİ", PanoMetni.odakEtiketi("yolunda"))
    }

    @Test
    fun halkaOraniEnAzVeEnCok() {
        assertEquals(0.0, PanoMetni.halkaOrani(kart(yon = "en_az", deger = null)), 1e-9)
        assertEquals(0.5, PanoMetni.halkaOrani(kart(yon = "en_az", deger = 5_000.0, tamEsik = 10_000.0)), 1e-9)
        assertEquals(1.0, PanoMetni.halkaOrani(kart(yon = "en_az", deger = 14_000.0, tamEsik = 10_000.0)), 1e-9)

        assertEquals(1.0, PanoMetni.halkaOrani(kart(yon = "en_cok", deger = null, tamEsik = 60.0)), 1e-9)
        assertEquals(0.75, PanoMetni.halkaOrani(kart(yon = "en_cok", deger = 15.0, tamEsik = 60.0)), 1e-9)
        assertEquals(0.0, PanoMetni.halkaOrani(kart(yon = "en_cok", deger = 75.0, tamEsik = 60.0)), 1e-9)
    }

    @Test
    fun kartAnaRakamBicimleri() {
        val enAz = PanoMetni.kartAnaRakam(
            kart(degerMetni = "7.340", limitMetni = "10.000", birim = "adım", yon = "en_az"),
        )
        assertEquals("7.340", enAz.buyuk)
        assertEquals("/ 10.000 adım", enAz.alt)

        val manuel = PanoMetni.kartAnaRakam(
            kart(degerMetni = "0", limitMetni = "1", birim = "tik", yon = "en_az", deger = 0.0, tamEsik = 1.0),
        )
        assertEquals("0", manuel.buyuk)
        assertEquals("/ 1", manuel.alt)

        val enCokKalan = PanoMetni.kartAnaRakam(
            kart(
                baslik = "Sosyal medya", degerMetni = "35", limitMetni = "60", birim = "dk",
                yon = "en_cok", deger = 35.0, tamEsik = 60.0,
            ),
        )
        assertEquals("25 dk", enCokKalan.buyuk)
        assertEquals("kalan · 35 / 60 dk", enCokKalan.alt)

        val enCokAsim = PanoMetni.kartAnaRakam(
            kart(
                baslik = "Sosyal medya", degerMetni = "75", limitMetni = "60", birim = "dk",
                yon = "en_cok", deger = 75.0, tamEsik = 60.0,
            ),
        )
        assertEquals("+15 dk", enCokAsim.buyuk)
        assertEquals("aşım · 75 / 60 dk", enCokAsim.alt)
    }

    @Test
    fun isaretGorunurlugu() {
        assertTrue(PanoMetni.isaretGosterilsinMi(kart(sonuc = "yok"), 0.5))
        assertFalse(PanoMetni.isaretGosterilsinMi(kart(sonuc = "tam"), 0.5))
        assertFalse(PanoMetni.isaretGosterilsinMi(kart(sonuc = "yok"), 0.02))
        assertFalse(PanoMetni.isaretGosterilsinMi(kart(sonuc = "yok"), 1.0))
        assertFalse(PanoMetni.isaretGosterilsinMi(kart(sonuc = "yok"), null))
    }

    @Test
    fun gecenSureVeTamamlananMetni() {
        assertEquals("Son güncelleme az önce", PanoMetni.gecenSureMetni(100_000L, 120_000L))
        assertEquals("Son güncelleme 5 dk önce", PanoMetni.gecenSureMetni(100_000L, 400_000L))
        assertEquals("Son güncelleme 2 sa önce", PanoMetni.gecenSureMetni(0L, 7_200_000L))
        assertEquals(
            "10.420 Adım",
            PanoMetni.tamamlananHapMetni(kart(baslik = "Adım", degerMetni = "10.420")),
        )
        assertEquals(
            "7 sa 30 dk Uyku",
            PanoMetni.tamamlananHapMetni(kart(baslik = "Uyku", degerMetni = "450", birim = "dk", deger = 450.0)),
        )
        assertEquals(
            "45 dk Satranç",
            PanoMetni.tamamlananHapMetni(kart(baslik = "Satranç", degerMetni = "45", birim = "dk", deger = 45.0)),
        )
    }

    @Test
    fun besUnvanIcinFarkliStiller() {
        val unvanlar = listOf(
            "Başlangıç",
            "Haftalık Zincir",
            "Gümüş Zincir",
            "Altın Zincir",
            "Efsane Zincir",
        )
        val stiller = unvanlar.map { PanoMetni.unvanStili(it) }.toSet()
        assertEquals(5, stiller.size)
    }
}
