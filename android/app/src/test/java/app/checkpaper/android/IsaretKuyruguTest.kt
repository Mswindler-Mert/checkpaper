package app.checkpaper.android

import kotlin.concurrent.thread
import java.util.concurrent.TimeUnit
import java.util.concurrent.CountDownLatch
import java.util.Collections
import java.io.IOException
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class IsaretKuyruguTest {
    private val adres = "https://abc.supabase.co/functions/v1/cihaz"
    private val anahtar = "ck_0123abcd_" + "a".repeat(64)
    private val bugun = "2026-12-20"

    private class SahteDepo : IsaretKuyrukDeposu {
        override var bekleyenIsaretlerJson: String? = null
    }

    private class SahteIstemci(val yanitla: (String) -> SunucuYaniti) : EsitlemeIstemcisi {
        val govdeler = ArrayList<String>()
        override fun gonder(adres: String, anahtar: String, govde: String): SunucuYaniti {
            govdeler.add(govde)
            return yanitla(govde)
        }
    }

    private fun kayit(hedef: String = "g1", tarih: String = bugun, deger: Double? = 1.0, not: String = "") =
        BekleyenIsaret(hedef, tarih, deger, not)

    @Test
    fun yazOkuGidisDonusVeNullDegerKorunur() {
        val liste = listOf(kayit(), kayit("g2", deger = null), kayit("g3", not = "Push"))
        assertEquals(liste, IsaretKuyrugu.oku(IsaretKuyrugu.yaz(liste)))
    }

    @Test
    fun bozukVeBosJsonBosListeVerir() {
        assertTrue(IsaretKuyrugu.oku(null).isEmpty())
        assertTrue(IsaretKuyrugu.oku("").isEmpty())
        assertTrue(IsaretKuyrugu.oku("{bozuk").isEmpty())
        assertTrue(IsaretKuyrugu.oku("""[{"hedefId":"","tarih":"2026-12-20"},5]""").isEmpty())
    }

    @Test
    fun ayniHedefVeTarihSonKararlaTekillesir() {
        var liste = IsaretKuyrugu.ekle(emptyList(), kayit(deger = 1.0), bugun)
        liste = IsaretKuyrugu.ekle(liste, kayit("g2"), bugun)
        liste = IsaretKuyrugu.ekle(liste, kayit(deger = null), bugun)
        assertEquals(2, liste.size)
        assertEquals("g2", liste[0].hedefId)
        assertEquals("g1", liste[1].hedefId)
        assertNull(liste[1].deger)
    }

    @Test
    fun kapasiteyiVeNotUzunluguSiniriniUygular() {
        var liste = emptyList<BekleyenIsaret>()
        for (i in 0 until 25) liste = IsaretKuyrugu.ekle(liste, kayit("g$i"), bugun)
        assertEquals(IsaretKuyrugu.EN_COK_KAYIT, liste.size)
        assertEquals("g24", liste.last().hedefId)
        assertEquals("g5", liste.first().hedefId)

        val uzun = IsaretKuyrugu.ekle(emptyList(), kayit(not = "x".repeat(500)), bugun)
        assertEquals(Isaretler.EN_UZUN_NOT, uzun[0].not.length)
    }

    @Test
    fun tarihPenceresiDisindakiVeBozukKayitlarAtilir() {
        val liste = listOf(
            kayit(tarih = "2026-12-12"), // -8 gün: bayat
            kayit("g2", tarih = "2026-12-13"), // -7 gün: sınırda geçerli
            kayit("g3", tarih = "2026-12-21"), // +1 gün: geçerli
            kayit("g4", tarih = "2026-12-22"), // +2 gün: geçersiz
            kayit("g5", tarih = "dun"),
        )
        assertEquals(listOf("g2", "g3"), IsaretKuyrugu.temizleBayatlar(liste, bugun).map { it.hedefId })
    }

    @Test
    fun govdeSunucuSemasinaUyar() {
        val o = JSONObject(IsaretKuyrugu.govde(listOf(kayit(deger = null), kayit("g2", deger = 2.5, not = "Pull"))))
        assertEquals(Payload.SURUM, o.getInt("surum"))
        val dizi = o.getJSONArray("isaretler")
        assertEquals(2, dizi.length())
        assertTrue(dizi.getJSONObject(0).isNull("deger"))
        assertEquals("g1", dizi.getJSONObject(0).getString("goal_id"))
        assertEquals(2.5, dizi.getJSONObject(1).getDouble("deger"), 0.0)
        assertEquals("Pull", dizi.getJSONObject(1).getString("not"))
    }

    @Test
    fun bosaltBasarilidaKuyruguTemizler() {
        val depo = SahteDepo()
        IsaretKuyrugu.ekle(depo, kayit(), bugun)
        IsaretKuyrugu.ekle(depo, kayit("g2"), bugun)
        val istemci = SahteIstemci { SunucuYaniti(200, "{}") }
        val sonuc = IsaretKuyrugu.bosalt(istemci, adres, anahtar, depo, bugun)
        assertEquals(2, sonuc.gonderilen)
        assertEquals(0, sonuc.kalan)
        assertNull(depo.bekleyenIsaretlerJson)
        assertEquals(1, istemci.govdeler.size)
    }

    @Test
    fun bosBuKuyrukAgaCikmaz() {
        val istemci = SahteIstemci { error("cagrilmamali") }
        val sonuc = IsaretKuyrugu.bosalt(istemci, adres, anahtar, SahteDepo(), bugun)
        assertEquals(0, sonuc.gonderilen + sonuc.kalan)
        assertTrue(istemci.govdeler.isEmpty())
    }

    @Test
    fun agHatasiVeGecicHatadaKuyrukKorunur() {
        for (yanit in listOf<() -> SunucuYaniti>(
            { throw IOException("yok") },
            { SunucuYaniti(503, "{}") },
            { SunucuYaniti(429, "{}") },
            { SunucuYaniti(401, "{}") },
            { SunucuYaniti(403, """{"hata":"kapsam_yok"}""") },
        )) {
            val depo = SahteDepo()
            IsaretKuyrugu.ekle(depo, kayit(), bugun)
            val sonuc = IsaretKuyrugu.bosalt(SahteIstemci { yanit() }, adres, anahtar, depo, bugun)
            assertEquals(0, sonuc.gonderilen)
            assertEquals(1, sonuc.kalan)
            assertEquals(1, IsaretKuyrugu.oku(depo.bekleyenIsaretlerJson).size)
        }
    }

    @Test
    fun toplu400TekTekDenenirBozukDusurulur() {
        val depo = SahteDepo()
        IsaretKuyrugu.ekle(depo, kayit("iyi"), bugun)
        IsaretKuyrugu.ekle(depo, kayit("bozuk"), bugun)
        IsaretKuyrugu.ekle(depo, kayit("iyi2"), bugun)
        val istemci = SahteIstemci { govde ->
            val dizi = JSONObject(govde).getJSONArray("isaretler")
            if (dizi.length() > 1 || dizi.getJSONObject(0).getString("goal_id") == "bozuk") {
                SunucuYaniti(400, """{"hata":"gecersiz_veri"}""")
            } else {
                SunucuYaniti(200, "{}")
            }
        }
        val sonuc = IsaretKuyrugu.bosalt(istemci, adres, anahtar, depo, bugun)
        assertEquals(2, sonuc.gonderilen)
        assertEquals(1, sonuc.reddedilen)
        assertEquals(0, sonuc.kalan)
        assertNull(depo.bekleyenIsaretlerJson)
    }

    @Test
    fun tekTekModdaGecicHataKalanlariKorur() {
        val depo = SahteDepo()
        IsaretKuyrugu.ekle(depo, kayit("a"), bugun)
        IsaretKuyrugu.ekle(depo, kayit("b"), bugun)
        IsaretKuyrugu.ekle(depo, kayit("c"), bugun)
        val istemci = SahteIstemci { govde ->
            val dizi = JSONObject(govde).getJSONArray("isaretler")
            when {
                dizi.length() > 1 -> SunucuYaniti(400, "{}")
                dizi.getJSONObject(0).getString("goal_id") == "b" -> SunucuYaniti(503, "{}")
                else -> SunucuYaniti(200, "{}")
            }
        }
        val sonuc = IsaretKuyrugu.bosalt(istemci, adres, anahtar, depo, bugun)
        assertEquals(1, sonuc.gonderilen)
        assertEquals(2, sonuc.kalan)
        assertEquals(listOf("b", "c"), IsaretKuyrugu.oku(depo.bekleyenIsaretlerJson).map { it.hedefId })
    }

    @Test
    fun gonderimSirasindaEklenenYeniKararEzilmez() {
        val depo = SahteDepo()
        IsaretKuyrugu.ekle(depo, kayit(deger = 1.0), bugun)
        val istemci = SahteIstemci {
            // Gönderim sürerken kullanıcı aynı hedefe yeni karar verir.
            IsaretKuyrugu.ekle(depo, kayit(deger = 3.0), bugun)
            SunucuYaniti(200, "{}")
        }
        IsaretKuyrugu.bosalt(istemci, adres, anahtar, depo, bugun)
        val kalan = IsaretKuyrugu.oku(depo.bekleyenIsaretlerJson)
        assertEquals(1, kalan.size)
        assertEquals(3.0, kalan[0].deger!!, 0.0)
    }

    @Test
    fun ozeteUygulaKartVeHedefiOptimistikGunceller() {
        val sonuc = IsaretKuyrugu.ozeteUygula(
            ozet(),
            listOf(kayit("g1", deger = 2.0, not = "Push"), kayit("g2", deger = null)),
        )
        val k1 = sonuc.kartlar[0]
        assertEquals("tam", k1.sonuc)
        assertEquals(100, k1.oran)
        assertEquals(2.0, k1.deger!!, 0.0)
        val k2 = sonuc.kartlar[1]
        assertEquals("yok", k2.sonuc)
        assertNull(k2.deger)
        assertEquals(2.0, sonuc.isaretHedefleri[0].bugunkuDeger!!, 0.0)
        assertEquals("Push", sonuc.isaretHedefleri[0].not)
        assertNull(sonuc.isaretHedefleri[1].bugunkuDeger)
        assertEquals("", sonuc.isaretHedefleri[1].not)
    }

    @Test
    fun ozeteUygulaEnCokHedefteLimitAsimindaYokDoner() {
        val ust = IsaretKuyrugu.ozeteUygula(ozet(), listOf(kayit("g2", deger = 3.0)))
        assertEquals("yok", ust.kartlar[1].sonuc)
        val alt = IsaretKuyrugu.ozeteUygula(ozet(), listOf(kayit("g2", deger = 1.0)))
        assertEquals("tam", alt.kartlar[1].sonuc)
    }

    @Test
    fun baskaGuneAitBekleyenOzeteUygulanmaz() {
        val o = ozet()
        assertEquals(o, IsaretKuyrugu.ozeteUygula(o, listOf(kayit("g1", tarih = "2026-12-19", deger = 2.0))))
        assertEquals(o, IsaretKuyrugu.ozeteUygula(o, emptyList()))
    }

    @Test
    fun optimistikOzetJsondanOkurVeBozukluktaNullVerir() {
        val json = ozet().jsonMetni()
        val kuyruk = IsaretKuyrugu.yaz(listOf(kayit("g1", deger = 2.0)))
        assertEquals("tam", IsaretKuyrugu.optimistikOzet(json, kuyruk)!!.kartlar[0].sonuc)
        assertEquals("yok", IsaretKuyrugu.optimistikOzet(json, null)!!.kartlar[0].sonuc)
        assertNull(IsaretKuyrugu.optimistikOzet(null, kuyruk))
    }

    @Test
    fun durumMetniYalnizBekleyenVarkenGelir() {
        assertNull(IsaretKuyrugu.durumMetni(0))
        assertEquals("Kuyrukta 2 işaret bekliyor", IsaretKuyrugu.durumMetni(2))
    }

    @Test
    fun gonderSonucuHatalariSiniflandirir() {
        fun s(kod: Int) = Isaretler.gonderSonuc(SahteIstemci { SunucuYaniti(kod, "{}") }, adres, anahtar, "g", bugun, 1.0, "")
        assertEquals(IsaretGonderimSonucu.Basarili, s(200))
        assertTrue(s(503) is IsaretGonderimSonucu.GeciciHata)
        assertTrue(s(429) is IsaretGonderimSonucu.GeciciHata)
        assertTrue(s(400) is IsaretGonderimSonucu.KaliciHata)
        assertTrue(s(401) is IsaretGonderimSonucu.KaliciHata)
        assertTrue(s(403) is IsaretGonderimSonucu.KaliciHata)
        val ag = Isaretler.gonderSonuc(SahteIstemci { throw IOException("x") }, adres, anahtar, "g", bugun, 1.0, "")
        assertTrue(ag is IsaretGonderimSonucu.GeciciHata)
    }

    private fun hedef(id: String, yon: String = "en_az", tam: Double = 2.0, deger: Double? = null) = IsaretHedefi(
        hedefId = id, baslik = id, metrik = "manuel", periyot = "gunluk", yon = yon,
        birim = "tik", tamEsik = tam, bugunkuDeger = deger, not = "eski",
    )

    private fun kart(id: String, yon: String = "en_az", tam: Double = 2.0) = WidgetKarti(
        hedefId = id, baslik = id, degerMetni = "—", limitMetni = "", birim = "tik", yon = yon,
        sonuc = "yok", deger = null, oran = 0, tamEsik = tam, metrik = "manuel",
    )

    private fun ozet() = WidgetOzeti(
        bugun = bugun, zincir = 3, hak = 1, unvan = "Başlangıç", kalkanKullanildi = false,
        kartlar = listOf(kart("g1"), kart("g2", yon = "en_cok", tam = 1.0)),
        hesapMs = 0L,
        isaretHedefleri = listOf(hedef("g1"), hedef("g2", "en_cok", 1.0, deger = 5.0)),
    )

    private fun gonder(depo: SahteDepo, istemci: EsitlemeIstemcisi, k: BekleyenIsaret) =
        IsaretKuyrugu.gonderKarar(istemci, adres, anahtar, depo, k)

    @Test
    fun gonderimSurerkenVerilenYeniKararKuyruktaKalir() {
        val depo = SahteDepo()
        val geriAl = IsaretKuyrugu.karar(depo, kayit(deger = null), bugun)
        // "Geri al" yoldayken hedefe tekrar dokunuluyor.
        val istemci = SahteIstemci {
            IsaretKuyrugu.ekle(depo, kayit(deger = 1.0), bugun)
            SunucuYaniti(200, "{}")
        }
        gonder(depo, istemci, geriAl)
        assertEquals(listOf(1.0), IsaretKuyrugu.oku(depo.bekleyenIsaretlerJson).map { it.deger })
    }

    @Test
    fun ayniDegerliYeniKararEskiGonderimleSilinmez() {
        val depo = SahteDepo()
        val ilk = IsaretKuyrugu.karar(depo, kayit(), bugun)
        val ikinci = IsaretKuyrugu.karar(depo, kayit(), bugun)
        gonder(depo, SahteIstemci { SunucuYaniti(200, "{}") }, ilk)
        assertEquals(listOf(ikinci), IsaretKuyrugu.oku(depo.bekleyenIsaretlerJson))
    }

    @Test
    fun geciciHataEskiKarariGeriGetirmez() {
        val depo = SahteDepo()
        val eski = IsaretKuyrugu.karar(depo, kayit(deger = 1.0), bugun)
        val istemci = SahteIstemci {
            IsaretKuyrugu.ekle(depo, kayit(deger = 3.0), bugun)
            throw IOException("yok")
        }
        gonder(depo, istemci, eski)
        assertEquals(listOf(3.0), IsaretKuyrugu.oku(depo.bekleyenIsaretlerJson).map { it.deger })
    }

    @Test
    fun yeniKararBasariylaGidinceEskiBekleyenDirilmez() {
        val depo = SahteDepo()
        IsaretKuyrugu.ekle(depo, kayit(deger = 1.0), bugun)
        val yeni = IsaretKuyrugu.karar(depo, kayit(deger = 5.0), bugun)
        gonder(depo, SahteIstemci { SunucuYaniti(200, "{}") }, yeni)
        assertTrue(IsaretKuyrugu.oku(depo.bekleyenIsaretlerJson).isEmpty())
    }

    @Test
    fun arkaPlanBosaltmasiSurerkenGeriAlOndanSonraGider() {
        val depo = SahteDepo()
        IsaretKuyrugu.ekle(depo, kayit(deger = 1.0), bugun)
        val varan = Collections.synchronizedList(ArrayList<String>())
        val yolda = CountDownLatch(1)
        val birak = CountDownLatch(1)
        val istemci = SahteIstemci { govde ->
            if (!JSONObject(govde).getJSONArray("isaretler").getJSONObject(0).isNull("deger")) {
                yolda.countDown()
                birak.await(5, TimeUnit.SECONDS)
                varan.add("bitti")
            } else {
                varan.add("geri al")
            }
            SunucuYaniti(200, "{}")
        }
        val arkaPlan = thread { IsaretKuyrugu.bosalt(istemci, adres, anahtar, depo, bugun) }
        assertTrue(yolda.await(5, TimeUnit.SECONDS))
        val geriAl = IsaretKuyrugu.karar(depo, kayit(deger = null), bugun)
        val arayuz = thread { gonder(depo, istemci, geriAl) }
        arayuz.join(300)
        birak.countDown()
        arkaPlan.join(5_000)
        arayuz.join(5_000)
        assertEquals(listOf("bitti", "geri al"), varan.toList())
        assertTrue(IsaretKuyrugu.oku(depo.bekleyenIsaretlerJson).isEmpty())
    }
}
