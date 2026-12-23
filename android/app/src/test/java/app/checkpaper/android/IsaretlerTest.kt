package app.checkpaper.android

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class IsaretlerTest {
    private val veri = JSONObject(
        """
        {"goals":[
          {"id":"g2","baslik":"Antrenman","metrik":"antrenman_sayisi","periyot":"haftalik","yon":"en_az","sira":2,"bitis_tarihi":null},
          {"id":"g1","baslik":"Kitap","metrik":"manuel","periyot":"gunluk","yon":"en_az","sira":1,"bitis_tarihi":null},
          {"id":"g3","baslik":"Bitmis","metrik":"manuel","periyot":"gunluk","yon":"en_az","sira":0,"bitis_tarihi":"2026-12-10"},
          {"id":"g4","baslik":"Gelecek","metrik":"manuel","periyot":"gunluk","yon":"en_az","sira":0,"bitis_tarihi":null}
        ],
        "goal_versions":[
          {"goal_id":"g1","gecerli_baslangic":"2026-11-01","tam_esik":1,"bronz_esik":null,"aktif_gunler":[1,2,3,4,5,6,7]},
          {"goal_id":"g1","gecerli_baslangic":"2026-12-01","tam_esik":2,"bronz_esik":null,"aktif_gunler":[1,2,3,4,5,6,7]},
          {"goal_id":"g2","gecerli_baslangic":"2026-11-01","tam_esik":4,"bronz_esik":3,"aktif_gunler":[1,2,3,4,5,6,7]},
          {"goal_id":"g3","gecerli_baslangic":"2026-11-01","tam_esik":1,"bronz_esik":null,"aktif_gunler":[1,2,3,4,5,6,7]},
          {"goal_id":"g4","gecerli_baslangic":"2026-12-20","tam_esik":1,"bronz_esik":null,"aktif_gunler":[1,2,3,4,5,6,7]}
        ],
        "manual_marks":[
          {"goal_id":"g2","tarih":"2026-12-16","deger":1,"not":"Push"},
          {"goal_id":"g1","tarih":"2026-12-15","deger":2,"not":""}
        ]}
        """.trimIndent(),
    )

    @Test
    fun bitmemisVeSurumuOlanHedeflerSirayla() {
        val liste = Isaretler.hedefleriOku(veri, "2026-12-16")
        assertEquals(listOf("g1", "g2"), liste.map { it.hedefId })
        assertEquals(2.0, liste[0].tamEsik, 0.0)
        assertNull(liste[0].bugunkuDeger)
        assertEquals(1.0, liste[1].bugunkuDeger!!, 0.0)
        assertEquals("Push", liste[1].not)
        assertEquals("haftalik", liste[1].periyot)
        assertEquals("adet", liste[1].birim)
    }

    @Test
    fun govdeSilmeIcinNullYazarVeNotuKirpar() {
        val sil = JSONObject(Isaretler.govde("g1", "2026-12-16", null, "  "))
        val satir = sil.getJSONArray("isaretler").getJSONObject(0)
        assertTrue(satir.isNull("deger"))
        assertEquals("", satir.getString("not"))
        assertEquals(1, sil.getInt("surum"))

        val uzun = JSONObject(Isaretler.govde("g1", "2026-12-16", 1.0, "x".repeat(300)))
        assertEquals(200, uzun.getJSONArray("isaretler").getJSONObject(0).getString("not").length)
    }

    @Test
    fun gonderimSonuclari() {
        fun istemci(kod: Int) = object : EsitlemeIstemcisi {
            override fun gonder(adres: String, anahtar: String, govde: String) = SunucuYaniti(kod, "{\"hata\":\"x\"}")
        }
        assertNull(Isaretler.gonder(istemci(200), "a", "k", "g1", "2026-12-16", 1.0, ""))
        assertEquals("Bu cihaz anahtarının yazma izni yok", Isaretler.gonder(istemci(403), "a", "k", "g1", "2026-12-16", 1.0, ""))
        val hatali = object : EsitlemeIstemcisi {
            override fun gonder(adres: String, anahtar: String, govde: String): SunucuYaniti = throw java.io.IOException()
        }
        assertEquals("Gönderilemedi: ağ hatası", Isaretler.gonder(hatali, "a", "k", "g1", "2026-12-16", 1.0, ""))
    }
}
