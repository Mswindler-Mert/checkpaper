package app.checkpaper.android

import java.time.LocalDate
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AkilliBildirimlerTest {
    private val tz: ZoneId = ZoneId.of("Europe/Istanbul")

    private fun ms(saat: Int, dakika: Int, gun: String = "2026-12-16"): Long =
        LocalDate.parse(gun).atTime(saat, dakika).atZone(tz).toInstant().toEpochMilli()

    private fun kart(
        baslik: String = "Satranç",
        yon: String = "en_az",
        deger: Double? = 8.0,
        tam: Double = 30.0,
        sonuc: String = "yok",
        birim: String = "dk",
    ) = WidgetKarti(
        hedefId = baslik,
        baslik = baslik,
        degerMetni = "",
        limitMetni = "",
        birim = birim,
        yon = yon,
        sonuc = sonuc,
        deger = deger,
        oran = 0,
        tamEsik = tam,
    )

    /** Varsayılan uyanık pencere 08:00–24:00 (20:00'de geçen oran = 0,75). */
    private fun ozet(
        vararg kartlar: WidgetKarti,
        bugun: String = "2026-12-16",
        zincir: Int = 10,
        hak: Int = 0,
        hesapMs: Long = ms(19, 0, bugun),
        uyanikBasMs: Long = ms(8, 0, bugun),
        uyanikBitMs: Long = ms(0, 0, LocalDate.parse(bugun).plusDays(1).toString()),
    ) = WidgetOzeti(
        bugun = bugun,
        zincir = zincir,
        hak = hak,
        unvan = OzetHesabi.unvan(zincir),
        kalkanKullanildi = false,
        kartlar = kartlar.toList(),
        hesapMs = hesapMs,
        uyanikBasMs = uyanikBasMs,
        uyanikBitMs = uyanikBitMs,
    )

    @Test
    fun saatPenceresiDisiVeIci() {
        val o = ozet(kart(deger = 8.0, tam = 30.0))

        // Pencere dışı: öğlen, 19:29, gece yarısı, sabaha karşı 03:30
        assertTrue(AkilliKarar.karar(o.copy(hesapMs = ms(11, 30)), ms(12, 0), tz) { null }.isEmpty())
        assertTrue(AkilliKarar.karar(o.copy(hesapMs = ms(19, 0)), ms(19, 29), tz) { null }.isEmpty())
        assertTrue(
            AkilliKarar.karar(
                o.copy(hesapMs = ms(23, 30)),
                ms(0, 0, "2026-12-17"),
                tz,
            ) { null }.isEmpty(),
        )
        assertTrue(
            AkilliKarar.karar(
                o.copy(hesapMs = ms(3, 0, "2026-12-17")),
                ms(3, 30, "2026-12-17"),
                tz,
            ) { null }.isEmpty(),
        )

        // Hatırlatma penceresi sınırları: 19:30 ve 22:29
        val bas = AkilliKarar.karar(o.copy(hesapMs = ms(19, 15)), ms(19, 30), tz) { null }
        assertEquals(listOf(AkilliKarar.TUR_HATIRLATMA), bas.map { it.tur })

        val bit = AkilliKarar.karar(o.copy(hesapMs = ms(22, 0)), ms(22, 29), tz) { null }
        assertEquals(listOf(AkilliKarar.TUR_HATIRLATMA), bit.map { it.tur })

        // Gün sonu özeti penceresi sınırları: 22:30 (hatırlatma değil) ve 23:59
        val ozetBas = AkilliKarar.karar(o.copy(hesapMs = ms(22, 15)), ms(22, 30), tz) { null }
        assertEquals(listOf(AkilliKarar.TUR_OZET), ozetBas.map { it.tur })

        val ozetSon = AkilliKarar.karar(o.copy(hesapMs = ms(23, 30)), ms(23, 59), tz) { null }
        assertEquals(listOf(AkilliKarar.TUR_OZET), ozetSon.map { it.tur })
    }

    @Test
    fun aksamHatirlatmasiEnAcilEnAzKartiSecerVeOdakBicimindeKurulur() {
        val simdi = ms(20, 0)
        // Uyanık pencere 1_000_000 ms; simdi tam 0,66 noktasında.
        val tek = ozet(
            kart(baslik = "Ders", deger = 130.0, tam = 210.0),
            kart(baslik = "Satranç", deger = 8.0, tam = 30.0),
            hesapMs = simdi - 60_000L,
            uyanikBasMs = simdi - 660_000L,
            uyanikBitMs = simdi + 340_000L,
        )
        val sonuc = AkilliKarar.karar(tek, simdi, tz) { null }
        assertEquals(1, sonuc.size)
        assertEquals(AkilliKarar.TUR_HATIRLATMA, sonuc[0].tur)
        assertEquals("Checkpaper", sonuc[0].baslik)
        assertEquals("Satranç: 12 dk geridesin. Tam halka için 22 dk kaldı.", sonuc[0].metin)

        // Öncelik: yetismez > geride (Ders geride, Satranç yetişmez → Satranç seçilir).
        val oncelik = ozet(
            kart(baslik = "Ders", deger = 120.0, tam = 200.0), // gecen=0.75 → geride
            kart(baslik = "Satranç", deger = 8.0, tam = 30.0), // gecen=0.75 → yetismez
            hesapMs = simdi - 60_000L,
        )
        val oncelikSonuc = AkilliKarar.karar(oncelik, simdi, tz) { null }
        assertEquals(1, oncelikSonuc.size)
        assertEquals("Satranç: 15 dk geridesin. Tam halka için 22 dk kaldı.", oncelikSonuc[0].metin)

        // Aynı öncelikte kart sırası korunur (iki geride kart → ilki seçilir).
        val sira = ozet(
            kart(baslik = "Ders", deger = 120.0, tam = 200.0),
            kart(baslik = "Okuma", deger = 60.0, tam = 100.0),
            hesapMs = simdi - 60_000L,
        )
        val siraSonuc = AkilliKarar.karar(sira, simdi, tz) { null }
        assertEquals(1, siraSonuc.size)
        assertEquals("Ders: 30 dk geridesin. Tam halka için 1 sa 20 dk kaldı.", siraSonuc[0].metin)

        // Yolunda ya da tamamlanmış en_az kart için hatırlatma çıkmaz.
        val yolunda = ozet(
            kart(baslik = "Satranç", deger = 20.0, tam = 30.0),
            kart(baslik = "Ders", deger = 200.0, tam = 200.0, sonuc = "tam"),
            hesapMs = simdi - 60_000L,
        )
        assertTrue(AkilliKarar.karar(yolunda, simdi, tz) { null }.isEmpty())
    }

    @Test
    fun enCokHedefHatirlatmaUretmez() {
        val simdi = ms(20, 0)
        val sadeceAsim = ozet(
            kart(baslik = "Sosyal medya", yon = "en_cok", deger = 75.0, tam = 60.0),
            hesapMs = simdi - 60_000L,
        )
        assertTrue(AkilliKarar.karar(sadeceAsim, simdi, tz) { null }.isEmpty())

        val limiteYakin = ozet(
            kart(baslik = "Sosyal medya", yon = "en_cok", deger = 50.0, tam = 60.0),
            kart(baslik = "Satranç", deger = 25.0, tam = 30.0), // yolunda
            hesapMs = simdi - 60_000L,
        )
        assertTrue(AkilliKarar.karar(limiteYakin, simdi, tz) { null }.isEmpty())

        // en_cok aşılsa bile geride olan en_az hedef varsa hatırlatma o en_az hedef için çıkar.
        val karisik = ozet(
            kart(baslik = "Sosyal medya", yon = "en_cok", deger = 75.0, tam = 60.0),
            kart(baslik = "Satranç", deger = 8.0, tam = 30.0),
            hesapMs = simdi - 60_000L,
        )
        val sonuc = AkilliKarar.karar(karisik, simdi, tz) { null }
        assertEquals(1, sonuc.size)
        assertTrue(sonuc[0].metin.startsWith("Satranç:"))
    }

    @Test
    fun ayniGunIkinciKezGonderilmez() {
        val gonderilen = HashMap<String, String>()
        val o = ozet(kart(deger = 8.0, tam = 30.0))

        // İlk akşam hatırlatması gönderilir, ikincisi gönderilmez.
        val ilk = AkilliKarar.karar(o.copy(hesapMs = ms(19, 45)), ms(20, 0), tz) { gonderilen[it] }
        assertEquals(1, ilk.size)
        gonderilen[ilk[0].tur] = o.bugun

        val ikinci = AkilliKarar.karar(o.copy(hesapMs = ms(20, 0)), ms(20, 15), tz) { gonderilen[it] }
        assertTrue(ikinci.isEmpty())

        // Gün sonu özeti ayrı türdür; aynı gün bir kez gider, ikincisi gitmez.
        val ozetIlk = AkilliKarar.karar(o.copy(hesapMs = ms(22, 30)), ms(22, 45), tz) { gonderilen[it] }
        assertEquals(listOf(AkilliKarar.TUR_OZET), ozetIlk.map { it.tur })
        gonderilen[ozetIlk[0].tur] = o.bugun

        val ozetIkinci = AkilliKarar.karar(o.copy(hesapMs = ms(22, 45)), ms(23, 0), tz) { gonderilen[it] }
        assertTrue(ozetIkinci.isEmpty())

        // Önceki günün kaydı bugünü engellemez.
        val ertesi = ozet(
            kart(deger = 8.0, tam = 30.0),
            bugun = "2026-12-17",
            hesapMs = ms(19, 45, "2026-12-17"),
        )
        val ertesiSonuc = AkilliKarar.karar(ertesi, ms(20, 0, "2026-12-17"), tz) { gonderilen[it] }
        assertEquals(listOf(AkilliKarar.TUR_HATIRLATMA), ertesiSonuc.map { it.tur })
    }

    @Test
    fun ucSaattenEskiOzetVeBosKartlarBildirimUretmez() {
        val simdi = ms(20, 0)
        val ucSaatMs = 3L * 60 * 60 * 1000

        // Tam 3 saatlik özet hâlâ geçerlidir.
        val sinir = ozet(kart(deger = 8.0, tam = 30.0), hesapMs = simdi - ucSaatMs)
        assertEquals(1, AkilliKarar.karar(sinir, simdi, tz) { null }.size)

        // 3 saatten 1 ms eski özet reddedilir.
        val eski = ozet(kart(deger = 8.0, tam = 30.0), hesapMs = simdi - ucSaatMs - 1L)
        assertTrue(AkilliKarar.karar(eski, simdi, tz) { null }.isEmpty())

        // hesapMs = 0 reddedilir.
        val sifir = ozet(kart(deger = 8.0, tam = 30.0), hesapMs = 0L)
        assertTrue(AkilliKarar.karar(sifir, simdi, tz) { null }.isEmpty())

        // Kart yoksa bildirim üretilmez.
        val bos = ozet(hesapMs = ms(22, 45))
        assertTrue(AkilliKarar.karar(bos, ms(23, 0), tz) { null }.isEmpty())
    }

    @Test
    fun gunSonuOzetiHepsiTamamMetni() {
        val simdi = ms(23, 0)
        val o = ozet(
            kart(baslik = "Satranç", deger = 35.0, tam = 30.0, sonuc = "tam"),
            kart(baslik = "Sosyal medya", yon = "en_cok", deger = 40.0, tam = 60.0, sonuc = "tam"),
            kart(baslik = "TikTok", yon = "en_cok", deger = null, tam = 15.0, sonuc = "yok"),
            zincir = 10,
            hesapMs = ms(22, 45),
        )
        val sonuc = AkilliKarar.karar(o, simdi, tz) { null }
        assertEquals(1, sonuc.size)
        assertEquals(AkilliKarar.TUR_OZET, sonuc[0].tur)
        assertEquals("Checkpaper", sonuc[0].baslik)
        assertEquals("Gün tamam! Zincir 10 gün 🔥", sonuc[0].metin)
    }

    @Test
    fun gunSonuOzetiEksikHedefVeKalkanCumlesi() {
        val simdi = ms(23, 0)
        val kartlar = arrayOf(
            kart(baslik = "Ders", deger = 120.0, tam = 120.0, sonuc = "tam"),
            kart(baslik = "Sosyal medya", yon = "en_cok", deger = 45.0, tam = 60.0, sonuc = "tam"),
            kart(baslik = "Satranç", deger = 8.0, tam = 30.0, sonuc = "yok"),
        )

        val kalkansiz = AkilliKarar.karar(
            ozet(*kartlar, hak = 0, hesapMs = ms(22, 45)),
            simdi,
            tz,
        ) { null }
        assertEquals(1, kalkansiz.size)
        assertEquals(
            "Bugün 2/3 hedef. Zinciri korumak için: Satranç (22 dk kaldı).",
            kalkansiz[0].metin,
        )
        assertFalse(kalkansiz[0].metin.contains("Kalkan"))

        val birKalkan = AkilliKarar.karar(
            ozet(*kartlar, hak = 1, hesapMs = ms(22, 45)),
            simdi,
            tz,
        ) { null }
        assertEquals(
            "Bugün 2/3 hedef. Zinciri korumak için: Satranç (22 dk kaldı). 🛡 Kalkan hakkın var (1/2), zincir kırılmaz.",
            birKalkan[0].metin,
        )

        val ikiKalkan = AkilliKarar.karar(
            ozet(*kartlar, hak = 2, hesapMs = ms(22, 45)),
            simdi,
            tz,
        ) { null }
        assertTrue(ikiKalkan[0].metin.contains("🛡 Kalkan hakkın var (2/2), zincir kırılmaz."))

        // Birden fazla eksik en_az varsa tamamlanma oranı en düşük olan seçilir.
        val cokEksik = AkilliKarar.karar(
            ozet(
                kart(baslik = "Ders", deger = 100.0, tam = 200.0, sonuc = "yok"),
                kart(baslik = "Adım", deger = 2000.0, tam = 10000.0, sonuc = "yok", birim = "adım"),
                hak = 0,
                hesapMs = ms(22, 45),
            ),
            simdi,
            tz,
        ) { null }
        assertEquals(
            "Bugün 0/2 hedef. Zinciri korumak için: Adım (8.000 adım kaldı).",
            cokEksik[0].metin,
        )

        // Tüm en_az tamam ama en_cok limiti aşıldıysa aşım bilgisi ve kalkan gösterilir.
        val limitAsimi = AkilliKarar.karar(
            ozet(
                kart(baslik = "Satranç", deger = 30.0, tam = 30.0, sonuc = "tam"),
                kart(baslik = "Sosyal medya", yon = "en_cok", deger = 75.0, tam = 60.0, sonuc = "yok"),
                hak = 1,
                hesapMs = ms(22, 45),
            ),
            simdi,
            tz,
        ) { null }
        assertEquals(
            "Bugün 1/2 hedef. Sosyal medya limiti 15 dk aşıldı. 🛡 Kalkan hakkın var (1/2), zincir kırılmaz.",
            limitAsimi[0].metin,
        )
    }

    @Test
    fun gunSonuOzetiKilometreTasiMetinleri() {
        val simdi = ms(23, 0)
        fun tamamMetni(zincir: Int): String = AkilliKarar.karar(
            ozet(
                kart(baslik = "Satranç", deger = 30.0, tam = 30.0, sonuc = "tam"),
                zincir = zincir,
                hesapMs = ms(22, 45),
            ),
            simdi,
            tz,
        ) { null }.single().metin

        assertEquals("Gün tamam! Zincir 6 gün 🔥 Haftalık Zincir'e 1 gün.", tamamMetni(6))
        assertEquals("Gün tamam! Zincir 7 gün 🔥 Yeni unvan: Haftalık Zincir!", tamamMetni(7))
        assertEquals("Gün tamam! Zincir 14 gün 🔥 Yeni unvan: Gümüş Zincir!", tamamMetni(14))
        assertEquals("Gün tamam! Zincir 20 gün 🔥", tamamMetni(20))
        assertEquals("Gün tamam! Zincir 27 gün 🔥 Altın Zincir'e 3 gün.", tamamMetni(27))
        assertEquals("Gün tamam! Zincir 30 gün 🔥 Yeni unvan: Altın Zincir!", tamamMetni(30))
        assertEquals("Gün tamam! Zincir 60 gün 🔥 Yeni unvan: Efsane Zincir!", tamamMetni(60))
        assertEquals("Gün tamam! Zincir 98 gün 🔥 100. güne 2 gün.", tamamMetni(98))
        assertEquals("Gün tamam! Zincir 100 gün 🔥 100. gün kilometre taşı!", tamamMetni(100))
        assertEquals("Gün tamam! Zincir 363 gün 🔥 365. güne 2 gün.", tamamMetni(363))
        assertEquals("Gün tamam! Zincir 365 gün 🔥 365. gün kilometre taşı!", tamamMetni(365))
        assertEquals("Gün tamam! Zincir 728 gün 🔥 730. güne 2 gün.", tamamMetni(728))
        assertEquals("Gün tamam! Zincir 730 gün 🔥 730. gün kilometre taşı!", tamamMetni(730))
    }

    @Test
    fun bekleyenIsaretHatirlatmayiSusturur() {
        val kayitli = ozet(kart(), hesapMs = ms(20, 0)).jsonMetni()
        val kuyruk = IsaretKuyrugu.yaz(listOf(BekleyenIsaret("Satranç", "2026-12-16", 30.0, "")))
        assertFalse(AkilliKarar.depodan(kayitli, null, ms(20, 0)) { null }!!.second.isEmpty())
        assertTrue(AkilliKarar.depodan(kayitli, kuyruk, ms(20, 0)) { null }!!.second.isEmpty())
    }

    @Test
    fun saatlerKullanicininSaatDilimineGoreOkunur() {
        val ny = ZoneId.of("America/New_York")
        fun nyMs(saat: Int) = LocalDate.parse("2026-12-16").atTime(saat, 0).atZone(ny).toInstant().toEpochMilli()
        fun bildirimSayisi(simdi: Long): Int {
            val ham = ozet(kart(), hesapMs = simdi, uyanikBasMs = nyMs(8), uyanikBitMs = nyMs(23))
            val kayitli = ham.copy(gorevOzeti = ham.gorevOzeti.copy(saatDilimi = ny.id)).jsonMetni()
            return AkilliKarar.depodan(kayitli, null, simdi) { null }!!.second.size
        }
        assertEquals(0, bildirimSayisi(ms(20, 0))) // İstanbul 20:00 = New York 12:00
        assertEquals(1, bildirimSayisi(nyMs(20)))
    }
}
