package app.checkpaper.android

import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class GorevlerTest {
    private val tz: ZoneId = ZoneId.of("Europe/Istanbul")
    private val gunBas: LocalTime = LocalTime.of(4, 0)

    private class SahteGecmis : GorevHatirlatmaGecmisi {
        val kayitlar = LinkedHashSet<String>()

        override fun gorevBildirildiMi(anahtar: String): Boolean = anahtar in kayitlar

        override fun gorevBildirildiIsaretle(anahtarlar: Collection<String>) {
            kayitlar.addAll(anahtarlar)
        }

        override fun gorevGecmisiniTemizle(bugun: String, simdiMs: Long) {
            kayitlar.retainAll { GorevHatirlatmaKarari.kayitGecerliMi(it, bugun, simdiMs) }
        }
    }

    private fun ms(gun: String, saat: Int, dakika: Int = 0): Long =
        LocalDate.parse(gun).atTime(saat, dakika).atZone(tz).toInstant().toEpochMilli()

    private fun gorev(
        id: String,
        baslik: String = "Görev $id",
        gun: String? = null,
        hafta: String? = null,
        sonTarihMs: Long? = null,
        yapildiMs: Long? = null,
        olusturulduMs: Long = ms("2026-12-10", 10, 0),
        tekrar: String? = null,
    ) = Gorev(
        id = id,
        baslik = baslik,
        isAdi = "",
        gun = gun?.let { LocalDate.parse(it) },
        hafta = hafta?.let { LocalDate.parse(it) },
        sonTarihMs = sonTarihMs,
        tahminiDk = null,
        zorluk = null,
        tekrar = tekrar,
        yapildiMs = yapildiMs,
        olusturulduMs = olusturulduMs,
    )

    private fun widgetOzeti(
        gorevOzeti: GorevOzeti,
        bugun: String = "2026-12-16",
        hesapMs: Long = ms(bugun, 9, 0),
        uyanikBasMs: Long = ms(bugun, 8, 0),
        uyanikBitMs: Long = ms(LocalDate.parse(bugun).plusDays(1).toString(), 0, 0),
    ) = WidgetOzeti(
        bugun = bugun,
        zincir = 5,
        hak = 1,
        unvan = "Başlangıç",
        kalkanKullanildi = false,
        kartlar = emptyList(),
        hesapMs = hesapMs,
        uyanikBasMs = uyanikBasMs,
        uyanikBitMs = uyanikBitMs,
        gorevOzeti = gorevOzeti,
    )

    @Test
    fun ayristirmaEksikAlanVeBozukSatirlariGuvenleAtlar() {
        // Eski sunucuda gorevler alanı yok -> boş liste, hata yok.
        assertTrue(Gorevler.ayristir(JSONObject()).isEmpty())
        assertTrue(Gorevler.ayristir(JSONObject().put("gorevler", JSONObject.NULL)).isEmpty())
        assertTrue(Gorevler.ayristir(JSONObject().put("gorevler", "dizi-degil")).isEmpty())

        val dizi = JSONArray()
            .put(
                JSONObject()
                    .put("id", "g1")
                    .put("baslik", "Raporu bitir")
                    .put("is_adi", "Proje")
                    .put("gun", "2026-12-16")
                    .put("hafta", JSONObject.NULL)
                    .put("son_tarih", "2026-12-16T18:00:00+03:00")
                    .put("tahmini_dk", 45)
                    .put("zorluk", "orta")
                    .put("tekrar", "gunluk")
                    .put("yapildi", JSONObject.NULL)
                    .put("olusturuldu", "2026-12-15T10:00:00Z"),
            )
            // Bozuk satırlar: başlık yok, geçersiz gün, geçersiz son_tarih, olusturuldu eksik, nesne değil.
            .put(JSONObject().put("id", "b1").put("baslik", "  ").put("olusturuldu", "2026-12-15T10:00:00Z"))
            .put(JSONObject().put("id", "b2").put("baslik", "X").put("gun", "2026-02-30").put("olusturuldu", "2026-12-15T10:00:00Z"))
            .put(JSONObject().put("id", "b3").put("baslik", "X").put("son_tarih", "bozuk").put("olusturuldu", "2026-12-15T10:00:00Z"))
            .put(JSONObject().put("id", "b4").put("baslik", "X"))
            .put(JSONObject().put("id", "b5").put("baslik", "X").put("tahmini_dk", "otuz").put("olusturuldu", "2026-12-15T10:00:00Z"))
            .put("nesne-degil")
            .put(JSONObject.NULL)
            .put(
                JSONObject()
                    .put("id", "g2")
                    .put("baslik", "Biten görev")
                    .put("is_adi", JSONObject.NULL)
                    .put("gun", "2026-12-16")
                    .put("hafta", JSONObject.NULL)
                    .put("son_tarih", JSONObject.NULL)
                    .put("tahmini_dk", JSONObject.NULL)
                    .put("zorluk", JSONObject.NULL)
                    .put("tekrar", JSONObject.NULL)
                    .put("yapildi", "2026-12-16T09:30:00+03:00")
                    .put("olusturuldu", "2026-12-16T07:00:00+03:00"),
            )

        val liste = Gorevler.ayristir(JSONObject().put("gorevler", dizi))
        assertEquals(2, liste.size)
        assertEquals("g1", liste[0].id)
        assertEquals("Raporu bitir", liste[0].baslik)
        assertEquals("Proje", liste[0].isAdi)
        assertEquals(LocalDate.of(2026, 12, 16), liste[0].gun)
        assertNull(liste[0].hafta)
        assertEquals(ms("2026-12-16", 18, 0), liste[0].sonTarihMs)
        assertEquals(45, liste[0].tahminiDk)
        assertEquals("orta", liste[0].zorluk)
        assertEquals("gunluk", liste[0].tekrar)
        assertNull(liste[0].yapildiMs)

        assertEquals("g2", liste[1].id)
        assertEquals("", liste[1].isAdi)
        assertEquals(ms("2026-12-16", 9, 30), liste[1].yapildiMs)
    }

    @Test
    fun gunBaslangici0400SinirindaGece0200OncekiGundur() {
        // 2026-12-16 02:00 (04:00 sınırından önce) -> mantıksal bugün = 2026-12-15
        val gece0200 = ms("2026-12-16", 2, 0)
        val dunPlanli = gorev("dun", "Dünkü görev", gun = "2026-12-15")
        val ikiGunOnce = gorev("eski", "İki gün önce", gun = "2026-12-14")
        val geceSonTarih = gorev("gece-st", "03:00 son tarih", sonTarihMs = ms("2026-12-16", 3, 0))
        val bugunTakvim = gorev("yarin", "16 Aralık görevi", gun = "2026-12-16")

        val ozet = Gorevler.ozetle(
            listOf(dunPlanli, ikiGunOnce, geceSonTarih, bugunTakvim),
            gece0200,
            gunBas,
            tz,
        )

        // ikiGunOnce geciken; dunPlanli ve geceSonTarih hâlâ bugün; 2026-12-16 henüz yarın (özette yok).
        assertEquals(0, ozet.biten)
        assertEquals(3, ozet.toplam)
        assertEquals(listOf("eski", "gece-st", "dun"), ozet.aciklar.map { it.id })
        assertTrue(ozet.aciklar[0].geciken)
        assertFalse(ozet.aciklar[1].geciken)
        assertFalse(ozet.aciklar[2].geciken)

        // 04:00 olunca mantıksal bugün 2026-12-16 olur: dunPlanli ve geceSonTarih geciken olur, bugunTakvim bugüne girer.
        val sabah0400 = ms("2026-12-16", 4, 0)
        val sonraki = Gorevler.ozetle(
            listOf(dunPlanli, ikiGunOnce, geceSonTarih, bugunTakvim),
            sabah0400,
            gunBas,
            tz,
        )
        assertEquals(listOf("eski", "gece-st", "dun", "yarin"), sonraki.aciklar.map { it.id })
        assertTrue(sonraki.aciklar[0].geciken)
        assertTrue(sonraki.aciklar[1].geciken)
        assertTrue(sonraki.aciklar[2].geciken)
        assertFalse(sonraki.aciklar[3].geciken)
    }

    @Test
    fun gecikmeKurallariVeSiralamaCoreIleAynidir() {
        // 2026-12-16 Çarşamba -> bu haftanın pazartesisi 2026-12-14
        val simdi = ms("2026-12-16", 14, 0)
        val gecenHafta = gorev("hafta-gec", "Geçen hafta", hafta = "2026-12-07")
        val dunGun = gorev("gun-gec", "Dün planlı", gun = "2026-12-15")
        val gecenSonTarih = gorev("st-gec", "Saati geçmiş", sonTarihMs = ms("2026-12-16", 12, 0))
        val bugunErkenSt = gorev("bugun-st", "16:00 teslim", sonTarihMs = ms("2026-12-16", 16, 0))
        val bugunA = gorev("b-id", "Bugün B", gun = "2026-12-16", olusturulduMs = ms("2026-12-16", 8, 0))
        val bugunB = gorev("a-id", "Bugün A", gun = "2026-12-16", olusturulduMs = ms("2026-12-16", 8, 0))
        val bugunOnceOlusan = gorev("once", "Önce oluşan", gun = "2026-12-16", olusturulduMs = ms("2026-12-15", 8, 0))
        val bugunBiten = gorev("biten1", "Bitti", gun = "2026-12-16", yapildiMs = ms("2026-12-16", 10, 0))
        val gecikenBugunBitti = gorev("biten2", "Geciken bitti", gun = "2026-12-15", yapildiMs = ms("2026-12-16", 11, 0))
        val dunBiten = gorev("dun-bitti", "Dün bitti", gun = "2026-12-15", yapildiMs = ms("2026-12-15", 18, 0))
        val buHaftaGunsuz = gorev("bu-hafta", "Bu hafta", hafta = "2026-12-14")

        val ozet = Gorevler.ozetle(
            listOf(
                bugunA, bugunB, bugunOnceOlusan, bugunErkenSt,
                gecenSonTarih, dunGun, gecenHafta,
                bugunBiten, gecikenBugunBitti, dunBiten, buHaftaGunsuz,
            ),
            simdi,
            gunBas,
            tz,
        )

        // 2 biten (bugunBiten + gecikenBugunBitti), 7 açık (3 geciken + 4 bugün) -> 2/9
        assertEquals(2, ozet.biten)
        assertEquals(9, ozet.toplam)
        // Sıra: gecikenler (hafta bitişi 13 Ara < dün bitişi 15 Ara < bugün 12:00 son tarih),
        // sonra bugünün bitmemişleri (16:00 son tarih < gün sonu [once, a-id, b-id]).
        assertEquals(
            listOf("hafta-gec", "gun-gec", "st-gec", "bugun-st", "once", "a-id", "b-id"),
            ozet.aciklar.map { it.id },
        )
        assertEquals(listOf(true, true, true, false, false, false, false), ozet.aciklar.map { it.geciken })
    }

    @Test
    fun sabahOzeti0900Ile1200ArasindaGundeBirKezVeIlkUcBasliklaGider() {
        val aciklar = listOf(
            GorevSatiri("1", "İlk görev", geciken = true),
            GorevSatiri("2", "İkinci görev", geciken = false),
            GorevSatiri("3", "Üçüncü görev", geciken = false),
            GorevSatiri("4", "Dördüncü görev", geciken = false),
        )
        val gorevOzeti = GorevOzeti(biten = 1, toplam = 5, aciklar = aciklar)
        val gecmis = SahteGecmis()

        // 08:59 -> pencere dışı
        assertTrue(
            GorevHatirlatmaKarari.karar(
                widgetOzeti(gorevOzeti, hesapMs = ms("2026-12-16", 8, 50)),
                ms("2026-12-16", 8, 59),
                gecmis,
                tz,
            ).isEmpty(),
        )
        // 12:00 -> pencere dışı
        assertTrue(
            GorevHatirlatmaKarari.karar(
                widgetOzeti(gorevOzeti, hesapMs = ms("2026-12-16", 11, 50)),
                ms("2026-12-16", 12, 0),
                gecmis,
                tz,
            ).isEmpty(),
        )

        // 09:00 -> gider: "Bugün 4 görev var" + ilk üç başlık
        val ilk = GorevHatirlatmaKarari.karar(
            widgetOzeti(gorevOzeti, hesapMs = ms("2026-12-16", 8, 55)),
            ms("2026-12-16", 9, 0),
            gecmis,
            tz,
        )
        assertEquals(1, ilk.size)
        assertEquals(GorevBildirimTuru.GUN_OZETI, ilk[0].tur)
        assertEquals("Bugün 4 görev var", ilk[0].baslik)
        assertEquals("İlk görev · İkinci görev · Üçüncü görev", ilk[0].metin)
        gecmis.gorevBildirildiIsaretle(ilk[0].isaretlenecekAnahtarlar)

        // Aynı gün 10:30 -> tekrar gitmez
        val ikinci = GorevHatirlatmaKarari.karar(
            widgetOzeti(gorevOzeti, hesapMs = ms("2026-12-16", 10, 15)),
            ms("2026-12-16", 10, 30),
            gecmis,
            tz,
        )
        assertTrue(ikinci.isEmpty())

        // Ertesi gün temizlenince yeniden gider
        gecmis.gorevGecmisiniTemizle("2026-12-17", ms("2026-12-17", 9, 0))
        val ertesi = GorevHatirlatmaKarari.karar(
            widgetOzeti(gorevOzeti, bugun = "2026-12-17", hesapMs = ms("2026-12-17", 8, 55)),
            ms("2026-12-17", 9, 0),
            gecmis,
            tz,
        )
        assertEquals(1, ertesi.size)
        assertEquals(GorevBildirimTuru.GUN_OZETI, ertesi[0].tur)

        // Açık görev yoksa sabah özeti üretilmez (hepsi bitmiş olsa bile).
        val hepsiBiten = GorevOzeti(biten = 3, toplam = 3, aciklar = emptyList())
        assertTrue(
            GorevHatirlatmaKarari.karar(
                widgetOzeti(hepsiBiten, bugun = "2026-12-18", hesapMs = ms("2026-12-18", 9, 0)),
                ms("2026-12-18", 9, 15),
                SahteGecmis(),
                tz,
            ).isEmpty(),
        )
    }

    @Test
    fun sonTarihIkiEsikTekrarBildirmemeVeUcSaatAtlama() {
        val sonTarih = ms("2026-12-17", 15, 0)
        val gorevOzeti = GorevOzeti(
            biten = 0,
            toplam = 0,
            aciklar = emptyList(),
            sonTarihliAciklar = listOf(GorevSonTarihi("t1", "Fatura öde", sonTarih)),
        )
        val gecmis = SahteGecmis()

        // 24 saat 0 dk kala: henüz 24 saatten az değil -> yok.
        assertTrue(
            GorevHatirlatmaKarari.karar(
                widgetOzeti(gorevOzeti, bugun = "2026-12-16", hesapMs = ms("2026-12-16", 14, 50)),
                ms("2026-12-16", 15, 0),
                gecmis,
                tz,
            ).isEmpty(),
        )

        // 20 saat kala (19:00) -> 24 saat bildirimi 1 kez gider.
        val b24 = GorevHatirlatmaKarari.karar(
            widgetOzeti(gorevOzeti, bugun = "2026-12-16", hesapMs = ms("2026-12-16", 18, 50)),
            ms("2026-12-16", 19, 0),
            gecmis,
            tz,
        )
        assertEquals(1, b24.size)
        assertEquals(GorevBildirimTuru.SON_TARIH, b24[0].tur)
        assertEquals(SonTarihEsigi.SAAT_24, b24[0].esik)
        assertEquals("Fatura öde", b24[0].baslik)
        gecmis.gorevBildirildiIsaretle(b24[0].isaretlenecekAnahtarlar)

        // 19 saat 45 dk kala -> tekrar gitmez.
        assertTrue(
            GorevHatirlatmaKarari.karar(
                widgetOzeti(gorevOzeti, bugun = "2026-12-16", hesapMs = ms("2026-12-16", 19, 10)),
                ms("2026-12-16", 19, 15),
                gecmis,
                tz,
            ).isEmpty(),
        )

        // 2 saat 30 dk kala (12:30) -> 3 saat bildirimi 1 kez gider.
        val b3 = GorevHatirlatmaKarari.karar(
            widgetOzeti(gorevOzeti, bugun = "2026-12-17", hesapMs = ms("2026-12-17", 12, 20)),
            ms("2026-12-17", 12, 30),
            gecmis,
            tz,
        )
        assertEquals(1, b3.size)
        assertEquals(SonTarihEsigi.SAAT_3, b3[0].esik)
        gecmis.gorevBildirildiIsaretle(b3[0].isaretlenecekAnahtarlar)

        // 1 saat kala -> tekrar gitmez.
        assertTrue(
            GorevHatirlatmaKarari.karar(
                widgetOzeti(gorevOzeti, bugun = "2026-12-17", hesapMs = ms("2026-12-17", 13, 50)),
                ms("2026-12-17", 14, 0),
                gecmis,
                tz,
            ).isEmpty(),
        )

        // Doğrudan 3 saat eşiğine ilk kez girilirse 24 saat bildirimi ayrıca gönderilmez; ikisi de işaretlenir.
        val yeniGecmis = SahteGecmis()
        val dogrudan3 = GorevHatirlatmaKarari.karar(
            widgetOzeti(gorevOzeti, bugun = "2026-12-17", hesapMs = ms("2026-12-17", 12, 50)),
            ms("2026-12-17", 13, 0),
            yeniGecmis,
            tz,
        )
        assertEquals(1, dogrudan3.size)
        assertEquals(SonTarihEsigi.SAAT_3, dogrudan3[0].esik)
        yeniGecmis.gorevBildirildiIsaretle(dogrudan3[0].isaretlenecekAnahtarlar)
        assertTrue(yeniGecmis.gorevBildirildiMi(GorevHatirlatmaKarari.sonTarihAnahtari("t1", sonTarih, SonTarihEsigi.SAAT_24)))
        assertTrue(yeniGecmis.gorevBildirildiMi(GorevHatirlatmaKarari.sonTarihAnahtari("t1", sonTarih, SonTarihEsigi.SAAT_3)))
    }

    @Test
    fun sonTarihDegisinceYenidenBildirilirVeGecmisTemizlenir() {
        val ilkSonTarih = ms("2026-12-17", 15, 0)
        val yeniSonTarih = ms("2026-12-18", 15, 0)
        val gecmis = SahteGecmis()

        val ilkOzet = GorevOzeti(
            biten = 0,
            toplam = 0,
            aciklar = emptyList(),
            sonTarihliAciklar = listOf(GorevSonTarihi("t1", "Sunum", ilkSonTarih)),
        )
        val ilkBildirim = GorevHatirlatmaKarari.karar(
            widgetOzeti(ilkOzet, bugun = "2026-12-17", hesapMs = ms("2026-12-17", 12, 50)),
            ms("2026-12-17", 13, 0),
            gecmis,
            tz,
        )
        assertEquals(1, ilkBildirim.size)
        gecmis.gorevBildirildiIsaretle(ilkBildirim[0].isaretlenecekAnahtarlar)

        // Aynı görev yeni son tarihle (20 saat kala) -> yeniden bildirilir.
        val degisenOzet = GorevOzeti(
            biten = 0,
            toplam = 0,
            aciklar = emptyList(),
            sonTarihliAciklar = listOf(GorevSonTarihi("t1", "Sunum", yeniSonTarih)),
        )
        val yeniBildirim = GorevHatirlatmaKarari.karar(
            widgetOzeti(degisenOzet, bugun = "2026-12-17", hesapMs = ms("2026-12-17", 18, 50)),
            ms("2026-12-17", 19, 0),
            gecmis,
            tz,
        )
        assertEquals(1, yeniBildirim.size)
        assertEquals(SonTarihEsigi.SAAT_24, yeniBildirim[0].esik)
        gecmis.gorevBildirildiIsaretle(yeniBildirim[0].isaretlenecekAnahtarlar)

        // İlk son tarih geçtiği için temizlikte silinir, geleceğe dönük yeni kayıt korunur.
        gecmis.gorevGecmisiniTemizle("2026-12-17", ms("2026-12-17", 19, 0))
        assertFalse(gecmis.gorevBildirildiMi(GorevHatirlatmaKarari.sonTarihAnahtari("t1", ilkSonTarih, SonTarihEsigi.SAAT_3)))
        assertTrue(gecmis.gorevBildirildiMi(GorevHatirlatmaKarari.sonTarihAnahtari("t1", yeniSonTarih, SonTarihEsigi.SAAT_24)))
    }

    @Test
    fun sessizSaatVeEskiOnbellekBildirimUretmez() {
        val sonTarih = ms("2026-12-17", 10, 0)
        val gorevOzeti = GorevOzeti(
            biten = 0,
            toplam = 1,
            aciklar = listOf(GorevSatiri("t1", "Sabah işi", geciken = false, sonTarihMs = sonTarih)),
            sonTarihliAciklar = listOf(GorevSonTarihi("t1", "Sabah işi", sonTarih)),
        )
        val gecmis = SahteGecmis()

        // Gece 02:00 (uyanık pencere 08:00-24:00 dışı) -> sessiz saat, bildirim yok ve geçmişe işlenmez.
        val geceOzet = widgetOzeti(
            gorevOzeti,
            bugun = "2026-12-16",
            hesapMs = ms("2026-12-17", 1, 50),
            uyanikBasMs = ms("2026-12-16", 8, 0),
            uyanikBitMs = ms("2026-12-17", 0, 0),
        )
        assertTrue(GorevHatirlatmaKarari.karar(geceOzet, ms("2026-12-17", 2, 0), gecmis, tz).isEmpty())
        assertTrue(gecmis.kayitlar.isEmpty())

        // Sabah 07:30 (uyanık başlangıcı 08:00 öncesi) -> sessiz saat, bildirim yok.
        val erkenOzet = widgetOzeti(
            gorevOzeti,
            bugun = "2026-12-17",
            hesapMs = ms("2026-12-17", 7, 20),
            uyanikBasMs = ms("2026-12-17", 8, 0),
            uyanikBitMs = ms("2026-12-18", 0, 0),
        )
        assertTrue(GorevHatirlatmaKarari.karar(erkenOzet, ms("2026-12-17", 7, 30), gecmis, tz).isEmpty())

        // 08:00 (uyanık pencere başladı, 2 saat kaldı) -> 3 saat eşiği gider.
        val uyanik = GorevHatirlatmaKarari.karar(
            erkenOzet.copy(hesapMs = ms("2026-12-17", 7, 50)),
            ms("2026-12-17", 8, 0),
            gecmis,
            tz,
        )
        assertEquals(1, uyanik.size)
        assertEquals(SonTarihEsigi.SAAT_3, uyanik[0].esik)

        // 3 saatten eski önbellek (çevrimdışı) -> bildirim yok.
        val bayat = erkenOzet.copy(hesapMs = ms("2026-12-17", 4, 59))
        assertTrue(GorevHatirlatmaKarari.karar(bayat, ms("2026-12-17", 8, 0), SahteGecmis(), tz).isEmpty())
    }

    @Test
    fun gorevlerZincirHalkaVeKalkaniEtkilemezVeEskiOnbellekHataVermez() {
        val akis = javaClass.classLoader!!.getResourceAsStream("ozet_vakalari.json")!!
        val dosya = JSONObject(akis.bufferedReader(Charsets.UTF_8).use { it.readText() })
        val temelVeri = dosya.getJSONObject("veri")
        val vaka = dosya.getJSONArray("vakalar").getJSONObject(0)
        val simdi = java.time.Instant.parse(vaka.getString("simdi")).toEpochMilli()

        val gorevsiz = OzetHesabi.hesapla(temelVeri, simdi)
        assertEquals(GorevOzeti.BOS, gorevsiz.gorevOzeti)

        val gorevliVeri = JSONObject(temelVeri.toString()).put(
            "gorevler",
            JSONArray().put(
                JSONObject()
                    .put("id", "g1")
                    .put("baslik", "Geciken iş")
                    .put("is_adi", "")
                    .put("gun", "2026-01-01")
                    .put("hafta", JSONObject.NULL)
                    .put("son_tarih", JSONObject.NULL)
                    .put("tahmini_dk", JSONObject.NULL)
                    .put("zorluk", JSONObject.NULL)
                    .put("tekrar", JSONObject.NULL)
                    .put("yapildi", JSONObject.NULL)
                    .put("olusturuldu", "2026-01-01T08:00:00Z"),
            ),
        )
        val gorevli = OzetHesabi.hesapla(gorevliVeri, simdi)
        assertEquals(gorevsiz.zincir, gorevli.zincir)
        assertEquals(gorevsiz.hak, gorevli.hak)
        assertEquals(gorevsiz.unvan, gorevli.unvan)
        assertEquals(gorevsiz.kalkanKullanildi, gorevli.kalkanKullanildi)
        assertEquals(gorevsiz.kartlar, gorevli.kartlar)
        assertEquals(1, gorevli.gorevOzeti.aciklar.size)
        assertTrue(gorevli.gorevOzeti.aciklar[0].geciken)

        // Eski önbellek JSON'unda gorevOzeti alanı yok -> hatasız boş özet.
        val eskiJson = JSONObject(gorevli.jsonMetni()).apply { remove("gorevOzeti") }.toString()
        val okunan = WidgetOzeti.jsondan(eskiJson)!!
        assertEquals(GorevOzeti.BOS, okunan.gorevOzeti)
    }
}
