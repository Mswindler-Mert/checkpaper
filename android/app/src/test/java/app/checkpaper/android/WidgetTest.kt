package app.checkpaper.android

import java.io.IOException
import java.time.Instant
import java.time.ZoneId
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WidgetTest {
    private class SahteDepo : WidgetDeposu {
        override var widgetOzeti: String? = null
        override var widgetDurumu: String? = null
    }

    private fun fixture(): JSONObject {
        val akis = javaClass.classLoader!!.getResourceAsStream("ozet_vakalari.json")
        assertNotNull(akis)
        return JSONObject(akis!!.bufferedReader(Charsets.UTF_8).use { it.readText() })
    }

    private fun kart(
        yon: String,
        sonuc: String,
        oran: Int,
        baslik: String = "Hedef",
        deger: Double? = 10.0,
        tamEsik: Double = 60.0,
    ) = WidgetKarti(
        hedefId = "h", baslik = baslik, degerMetni = "10", limitMetni = "60", birim = "dk",
        yon = yon, sonuc = sonuc, deger = deger, oran = oran, tamEsik = tamEsik,
    )

    @Test
    fun cubukTuruYonVeSonucaGoreSecilir() {
        assertEquals("tam", WidgetMetni.cubukTuru(kart("en_az", "tam", 100)))
        assertEquals("bronz", WidgetMetni.cubukTuru(kart("en_az", "bronz", 40)))
        assertEquals("devam", WidgetMetni.cubukTuru(kart("en_az", "yok", 10)))
        assertEquals("devam", WidgetMetni.cubukTuru(kart("en_cok", "tam", 50)))
        assertEquals("bronz", WidgetMetni.cubukTuru(kart("en_cok", "tam", 85)))
        assertEquals("bronz", WidgetMetni.cubukTuru(kart("en_cok", "bronz", 100)))
        assertEquals("asim", WidgetMetni.cubukTuru(kart("en_cok", "yok", 100)))
    }

    @Test
    fun cubukRengiHedefRengiBronzVeAsimiAyirir() {
        assertEquals(Tema.SEHIR.hedefRengi(0), WidgetMetni.cubukRengi(kart("en_az", "tam", 100), 0, Tema.SEHIR))
        assertEquals(Tema.SEHIR.hedefRengi(2), WidgetMetni.cubukRengi(kart("en_az", "yok", 40), 2, Tema.SEHIR))
        assertEquals(Tema.SEHIR.hedefRengi(1), WidgetMetni.cubukRengi(kart("en_cok", "tam", 50), 1, Tema.SEHIR))
        assertEquals(Tema.BRONZ, WidgetMetni.cubukRengi(kart("en_az", "bronz", 40), 0, Tema.SEHIR))
        assertEquals(Tema.BRONZ, WidgetMetni.cubukRengi(kart("en_cok", "tam", 85), 1, Tema.SEHIR))
        assertEquals(Tema.KIRMIZI, WidgetMetni.cubukRengi(kart("en_cok", "yok", 100), 3, Tema.SEHIR))
    }

    @Test
    fun verisizEnCokHedefiAsimSayilmaz() {
        val verisiz = kart("en_cok", "yok", 0, deger = null)
        assertEquals("devam", WidgetMetni.cubukTuru(verisiz))
        assertEquals(Tema.SEHIR.hedefRengi(3), WidgetMetni.cubukRengi(verisiz, 3, Tema.SEHIR))
    }

    @Test
    fun halkaOraniYonVeEsigeGoreHesaplanir() {
        assertEquals(0f, WidgetMetni.halkaOrani(kart("en_az", "yok", 0, deger = null, tamEsik = 60.0)), 1e-4f)
        assertEquals(0.5f, WidgetMetni.halkaOrani(kart("en_az", "yok", 50, deger = 30.0, tamEsik = 60.0)), 1e-4f)
        assertEquals(1f, WidgetMetni.halkaOrani(kart("en_az", "tam", 100, deger = 90.0, tamEsik = 60.0)), 1e-4f)
        assertEquals(1f, WidgetMetni.halkaOrani(kart("en_az", "tam", 100, deger = 0.0, tamEsik = 0.0)), 1e-4f)

        assertEquals(1f, WidgetMetni.halkaOrani(kart("en_cok", "tam", 0, deger = null, tamEsik = 60.0)), 1e-4f)
        assertEquals(0.75f, WidgetMetni.halkaOrani(kart("en_cok", "tam", 25, deger = 15.0, tamEsik = 60.0)), 1e-4f)
        assertEquals(0f, WidgetMetni.halkaOrani(kart("en_cok", "yok", 100, deger = 75.0, tamEsik = 60.0)), 1e-4f)
        assertEquals(1f, WidgetMetni.halkaOrani(kart("en_cok", "tam", 0, deger = 0.0, tamEsik = 0.0)), 1e-4f)
        assertEquals(0f, WidgetMetni.halkaOrani(kart("en_cok", "yok", 100, deger = 5.0, tamEsik = 0.0)), 1e-4f)
    }

    @Test
    fun boyutSecimiVeArkaplanOlcusuSinirlidir() {
        assertFalse(WidgetMetni.kucukMu(0))
        assertFalse(WidgetMetni.kucukMu(-10))
        assertTrue(WidgetMetni.kucukMu(110))
        assertTrue(WidgetMetni.kucukMu(179))
        assertFalse(WidgetMetni.kucukMu(180))
        assertFalse(WidgetMetni.kucukMu(300))

        val (kw, kh) = WidgetMetni.arkaplanOlcusu(130, 130, kucuk = true, yogunluk = 3f)
        assertTrue(kw in 64..420 && kh in 64..420)
        assertTrue(kw * kh <= 90_000)

        val (bw, bh) = WidgetMetni.arkaplanOlcusu(480, 480, kucuk = false, yogunluk = 3f)
        assertTrue(bw in 64..420 && bh in 64..420)
        assertTrue(bw * bh <= 90_000)

        val (vw, vh) = WidgetMetni.arkaplanOlcusu(0, 0, kucuk = false, yogunluk = 2f)
        assertTrue(vw > vh)
        assertTrue(vw * vh <= 90_000)
    }

    @Test
    fun satirMetinleri() {
        assertEquals("✓ Adım", WidgetMetni.satirBasligi(kart("en_az", "tam", 100, "Adım")))
        assertEquals("Sosyal", WidgetMetni.satirBasligi(kart("en_cok", "tam", 20, "Sosyal")))
        assertEquals("10 / 60 dk", WidgetMetni.satirDegeri(kart("en_az", "yok", 16)))
        assertEquals("10 / en çok 60 dk", WidgetMetni.satirDegeri(kart("en_cok", "tam", 16)))
        val tik = kart("en_az", "yok", 0).copy(birim = "tik", degerMetni = "—", limitMetni = "1")
        assertEquals("— / 1", WidgetMetni.satirDegeri(tik))
    }

    @Test
    fun ustMetinler() {
        val kartlar = listOf(
            kart("en_az", "tam", 100, "Adım"),
            kart("en_az", "tam", 100, "Ders"),
            kart("en_cok", "tam", 30, "Sosyal"),
            kart("en_az", "bronz", 50, "Uyku"),
            kart("en_cok", "yok", 100, "YouTube"),
        )
        val ozet = WidgetOzeti("2026-12-14", 12, 1, "Haftalık Zincir", true, kartlar, 0L)
        assertEquals("🔥 12 gün", WidgetMetni.zincirMetni(ozet))
        assertEquals("🔥 12 gün · 🛡 1/2", WidgetMetni.baslikMetni(ozet))
        assertEquals("Sırada" to "Uyku", SehirHesabi.siradakiIs(ozet))
        assertEquals("Bugün" to "Boş", SehirHesabi.siradakiIs(ozet.copy(kartlar = emptyList())))
        assertEquals("Haftalık Zincir · 🛡 1 · kalkan kullanıldı", WidgetMetni.altMetni(ozet))
        assertEquals("Başlangıç", WidgetMetni.altMetni(ozet.copy(hak = 0, kalkanKullanildi = false, unvan = "Başlangıç")))
        val saat = Instant.parse("2026-12-14T11:32:00Z").toEpochMilli()
        val tz = ZoneId.of("Europe/Istanbul")
        assertEquals("Son: 14:32", WidgetMetni.guncellemeMetni(saat, tz))
        assertEquals("Son: 14:32", WidgetMetni.ustNot(null, saat, tz))
        assertEquals("⚠ ağ hatası", WidgetMetni.ustNot("Güncellenemedi: ağ hatası", saat, tz))
        assertEquals("Güncelleniyor…", WidgetMetni.ustNot("Güncelleniyor…", saat, tz))
    }

    @Test
    fun satirPlaniFazlaHedefiOzetNotunaCevirir() {
        assertEquals(0 to 0, WidgetMetni.satirPlani(0))
        assertEquals(4 to 0, WidgetMetni.satirPlani(4))
        assertEquals(3 to 2, WidgetMetni.satirPlani(5))
        assertEquals(3 to 6, WidgetMetni.satirPlani(9))
        assertEquals("+2 hedef daha", WidgetMetni.fazlaMetni(2))
    }

    @Test
    fun gorevSatirMetinleriVeGecikenRengi() {
        val geciken = GorevSatiri("1", "Raporu gönder", geciken = true)
        val bugun = GorevSatiri("2", "Markete uğra", geciken = false)
        val ozet = GorevOzeti(biten = 2, toplam = 5, aciklar = listOf(geciken, bugun))

        assertEquals("Görevler 2/5", WidgetMetni.gorevBaslikMetni(ozet))
        assertEquals("• Raporu gönder", WidgetMetni.gorevSatirMetni(geciken))
        assertEquals(Tema.TURUNCU, WidgetMetni.gorevSatirRengi(geciken))
        assertEquals(Tema.YAZI, WidgetMetni.gorevSatirRengi(bugun))
        assertEquals("+2 daha", WidgetMetni.gorevFazlaMetni(2))
    }

    @Test
    fun esitleyiciBasariyaOzetiYazarVeDurumuTemizler() {
        val dosya = fixture()
        val yanit = JSONObject().put("surum", 1).put("veri", dosya.getJSONObject("veri")).toString()
        val depo = SahteDepo().also { it.widgetDurumu = "eski hata" }
        val kaynak = object : HedefKaynagi {
            override fun cek(adres: String, anahtar: String) = SunucuYaniti(200, yanit)
        }
        val simdi = Instant.parse(dosya.getJSONArray("vakalar").getJSONObject(0).getString("simdi")).toEpochMilli()
        assertTrue(WidgetEsitleyici(kaynak, depo).calistir("https://x.supabase.co/functions/v1/cihaz", "ck_a_b", simdi))
        assertNull(depo.widgetDurumu)
        assertEquals(12, WidgetOzeti.jsondan(depo.widgetOzeti)!!.zincir)
    }

    @Test
    fun esitleyiciHatadaSonIyiOzetiKorur() {
        val depo = SahteDepo().also { it.widgetOzeti = "{\"iyi\":true}" }
        val ag = object : HedefKaynagi {
            override fun cek(adres: String, anahtar: String): SunucuYaniti = throw IOException("yok")
        }
        assertFalse(WidgetEsitleyici(ag, depo).calistir("https://x.supabase.co/functions/v1/cihaz", "ck_a_b", 0L))
        assertEquals("{\"iyi\":true}", depo.widgetOzeti)
        assertEquals("Güncellenemedi: ağ hatası", depo.widgetDurumu)

        val bozuk = object : HedefKaynagi {
            override fun cek(adres: String, anahtar: String) = SunucuYaniti(200, "{bozuk")
        }
        assertFalse(WidgetEsitleyici(bozuk, depo).calistir("https://x.supabase.co/functions/v1/cihaz", "ck_a_b", 0L))
        assertEquals("Güncellenemedi: beklenmeyen yanıt", depo.widgetDurumu)

        val yetkisiz = object : HedefKaynagi {
            override fun cek(adres: String, anahtar: String) = SunucuYaniti(401, "{}")
        }
        assertFalse(WidgetEsitleyici(yetkisiz, depo).calistir("https://x.supabase.co/functions/v1/cihaz", "ck_a_b", 0L))
        assertTrue(depo.widgetDurumu!!.startsWith("Güncellenemedi"))
        assertEquals("{\"iyi\":true}", depo.widgetOzeti)
    }

    @Test
    fun ekranOlculeriDikteYuksegiYataydaGenisiSecer() {
        // Ornek 4x2: dik ekranda 223 dp yer var, gorevler sigar; yatayda sigmaz.
        val o = WidgetMetni.ekranOlculeri(361, 687, 128, 223)
        assertEquals(361 to 223, o.dik)
        assertEquals(687 to 128, o.yatay)
        assertTrue(PanoYerlesimi.widgetGorevPlani(o.dik.first, o.dik.second, 5, 6).goster)
        assertFalse(PanoYerlesimi.widgetGorevPlani(o.yatay.first, o.yatay.second, 5, 6).goster)

        // Üst sınır bildirilmemişse alt sınır, hiçbiri yoksa 0 kalır.
        assertEquals(WidgetOlculeri(300 to 140, 300 to 140), WidgetMetni.ekranOlculeri(300, 0, 140, 0))
        assertEquals(WidgetOlculeri(0 to 0, 0 to 0), WidgetMetni.ekranOlculeri(0, 0, 0, 0))
    }
}
