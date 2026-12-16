package app.checkpaper.android

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** `apps/wallpaper/src/gorunum.test.ts` ve `core/tempo.test.ts` ile aynı vakalar. */
class TempoTest {
    private fun kart(
        baslik: String = "Satranç",
        yon: String = "en_az",
        deger: Double? = 0.0,
        tam: Double = 30.0,
        sonuc: String = "yok",
        birim: String = "dk",
    ) = WidgetKarti(
        hedefId = baslik, baslik = baslik, degerMetni = "", limitMetni = "", birim = birim,
        yon = yon, sonuc = sonuc, deger = deger, oran = 0, tamEsik = tam,
    )

    /** Uyanık pencere 0..1000 ms; `simdiMs` doğrudan geçen oranı verir (ör. 660 → 0,66). */
    private fun ozet(vararg kartlar: WidgetKarti) = WidgetOzeti(
        bugun = "2026-12-16", zincir = 0, hak = 0, unvan = "Başlangıç", kalkanKullanildi = false,
        kartlar = kartlar.toList(), hesapMs = 0L, uyanikBasMs = 1_000L, uyanikBitMs = 2_000L,
    )

    @Test
    fun miktarBicimleri() {
        assertEquals("45 dk", Tempo.miktar(45.0, "dk"))
        assertEquals("1 sa 05 dk", Tempo.miktar(65.0, "dk"))
        assertEquals("2 sa", Tempo.miktar(120.0, "dk"))
        assertEquals("12 dk", Tempo.miktar(11.2, "dk"))
        assertEquals("0 adet", Tempo.miktar(-3.0, "adet"))
    }

    @Test
    fun enCokEsikleri() {
        assertEquals(TempoDurumu.YOLUNDA, Tempo.hesapla(kart(yon = "en_cok", tam = 60.0, deger = 40.0), 0.5).durum)
        assertEquals(TempoDurumu.GERIDE, Tempo.hesapla(kart(yon = "en_cok", tam = 60.0, deger = 48.0), 0.5).durum)
        assertEquals(TempoDurumu.YETISMEZ, Tempo.hesapla(kart(yon = "en_cok", tam = 60.0, deger = 61.0), 0.5).durum)
    }

    @Test
    fun enAzTempo() {
        assertEquals(TempoDurumu.YOLUNDA, Tempo.hesapla(kart(deger = 13.0), 0.5).durum)
        assertEquals(TempoDurumu.GERIDE, Tempo.hesapla(kart(deger = 8.0), 0.5).durum)
        assertEquals(TempoDurumu.YETISMEZ, Tempo.hesapla(kart(deger = 2.0), 0.8).durum)
        assertEquals(TempoDurumu.YETISMEZ, Tempo.hesapla(kart(deger = 2.0), 1.0).durum)
        assertEquals(TempoDurumu.GERIDE, Tempo.hesapla(kart(deger = 12.0, sonuc = "bronz"), 1.0).durum)
    }

    @Test
    fun odakGerideHedefiSoyler() {
        val o = Tempo.odak(
            ozet(kart(baslik = "Ders", deger = 130.0, tam = 210.0), kart(deger = 8.0)),
            1_660L,
        )!!
        assertEquals("Satranç: ", o.on)
        assertEquals("12 dk geridesin", o.vurgu)
        assertEquals(". Tam halka için 22 dk kaldı.", o.son)
    }

    @Test
    fun odakLimitAsiminiOnceSoyler() {
        val o = Tempo.odak(
            ozet(kart(deger = 8.0), kart(baslik = "Sosyal medya", yon = "en_cok", tam = 60.0, deger = 75.0)),
            1_600L,
        )!!
        assertEquals("yetismez", o.ton)
        assertEquals("limit 15 dk aşıldı", o.vurgu)
    }

    @Test
    fun odakHepsiTamamVeBos() {
        assertEquals("tamam", Tempo.odak(ozet(kart(deger = 40.0, sonuc = "tam")), 1_500L)!!.ton)
        assertNull(Tempo.odak(ozet(), 1_500L))
    }

    @Test
    fun pencereBilinmiyorsaSifir() {
        val o = ozet().copy(uyanikBasMs = 0L, uyanikBitMs = 0L)
        assertEquals(0.0, Tempo.gunIlerlemesi(o, 5_000L), 0.0)
        assertEquals(0.5, Tempo.gunIlerlemesi(ozet(), 1_500L), 1e-9)
    }
}
