package app.checkpaper.android

import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeParseException
import org.json.JSONArray
import org.json.JSONObject

/** `arkaplan` yanıtından ayrıştırılan tek seferlik görev (saf veri; Android bağımlılığı yok). */
data class Gorev(
    val id: String,
    val baslik: String,
    val isAdi: String,
    val gun: LocalDate?,
    val hafta: LocalDate?,
    val sonTarihMs: Long?,
    val tahminiDk: Int?,
    val zorluk: String?,
    val tekrar: String?,
    val yapildiMs: Long?,
    val olusturulduMs: Long,
)

enum class GorevBolumu { GECIKEN, BUGUN, HAFTA, SONRA, BITEN }

/** Widget ve sabah özetinde gösterilen açık görev satırı (gecikenler önce, sonra bugün). */
data class GorevSatiri(
    val id: String,
    val baslik: String,
    val geciken: Boolean,
    val sonTarihMs: Long? = null,
) {
    fun json(): JSONObject = JSONObject()
        .put("id", id)
        .put("baslik", baslik)
        .put("geciken", geciken)
        .also { o -> if (sonTarihMs != null) o.put("sonTarihMs", sonTarihMs) }

    companion object {
        fun jsondan(o: JSONObject): GorevSatiri? {
            val id = if (o.isNull("id")) "" else o.optString("id", "").trim()
            val baslik = if (o.isNull("baslik")) "" else o.optString("baslik", "").trim()
            if (id.isEmpty() || baslik.isEmpty()) return null
            val sonTarihMs = if (o.has("sonTarihMs") && !o.isNull("sonTarihMs")) {
                val ham = o.opt("sonTarihMs") as? Number ?: return null
                ham.toLong()
            } else {
                null
            }
            return GorevSatiri(
                id = id,
                baslik = baslik,
                geciken = o.optBoolean("geciken", false),
                sonTarihMs = sonTarihMs,
            )
        }
    }
}

/** Son tarih hatırlatması için bitmemiş ve son tarihi olan görev kaydı. */
data class GorevSonTarihi(
    val id: String,
    val baslik: String,
    val sonTarihMs: Long,
) {
    fun json(): JSONObject = JSONObject()
        .put("id", id)
        .put("baslik", baslik)
        .put("sonTarihMs", sonTarihMs)

    companion object {
        fun jsondan(o: JSONObject): GorevSonTarihi? {
            val id = if (o.isNull("id")) "" else o.optString("id", "").trim()
            val baslik = if (o.isNull("baslik")) "" else o.optString("baslik", "").trim()
            if (id.isEmpty() || baslik.isEmpty() || o.isNull("sonTarihMs")) return null
            val sonTarihMs = (o.opt("sonTarihMs") as? Number)?.toLong() ?: return null
            return GorevSonTarihi(id = id, baslik = baslik, sonTarihMs = sonTarihMs)
        }
    }
}

/**
 * Widget ve hatırlatmalar için önbelleklenen görev özeti.
 * `biten` / `toplam`: bugünün bitenleri ile açık (geciken + bugünün bitmemiş) görevlerinin oranı.
 * Görevler zinciri, halkayı ve kalkanı hiçbir zaman etkilemez.
 */
data class GorevOzeti(
    val biten: Int,
    val toplam: Int,
    val aciklar: List<GorevSatiri>,
    val sonTarihliAciklar: List<GorevSonTarihi> = emptyList(),
    val saatDilimi: String = Gorevler.VARSAYILAN_SAAT_DILIMI_AD,
) {
    fun json(): JSONObject = JSONObject()
        .put("biten", biten)
        .put("toplam", toplam)
        .put("saatDilimi", saatDilimi)
        .put("aciklar", JSONArray().also { d -> aciklar.forEach { d.put(it.json()) } })
        .put(
            "sonTarihliAciklar",
            JSONArray().also { d -> sonTarihliAciklar.forEach { d.put(it.json()) } },
        )

    companion object {
        val BOS = GorevOzeti(
            biten = 0,
            toplam = 0,
            aciklar = emptyList(),
            sonTarihliAciklar = emptyList(),
            saatDilimi = Gorevler.VARSAYILAN_SAAT_DILIMI_AD,
        )

        fun jsondan(o: JSONObject?): GorevOzeti {
            if (o == null) return BOS
            val acikDizi = o.optJSONArray("aciklar")
            val aciklar = ArrayList<GorevSatiri>()
            if (acikDizi != null) {
                for (i in 0 until acikDizi.length()) {
                    val satir = acikDizi.optJSONObject(i)?.let { GorevSatiri.jsondan(it) } ?: continue
                    aciklar.add(satir)
                }
            }
            val sonTarihDizi = o.optJSONArray("sonTarihliAciklar")
            val sonTarihli = ArrayList<GorevSonTarihi>()
            if (sonTarihDizi != null) {
                for (i in 0 until sonTarihDizi.length()) {
                    val satir = sonTarihDizi.optJSONObject(i)?.let { GorevSonTarihi.jsondan(it) } ?: continue
                    sonTarihli.add(satir)
                }
            }
            val biten = o.optInt("biten", 0).coerceAtLeast(0)
            val toplam = o.optInt("toplam", biten + aciklar.size).coerceAtLeast(biten + aciklar.size)
            val saatDilimi = if (o.isNull("saatDilimi")) {
                Gorevler.VARSAYILAN_SAAT_DILIMI_AD
            } else {
                o.optString("saatDilimi", Gorevler.VARSAYILAN_SAAT_DILIMI_AD)
                    .ifBlank { Gorevler.VARSAYILAN_SAAT_DILIMI_AD }
            }
            return GorevOzeti(
                biten = biten,
                toplam = toplam,
                aciklar = aciklar,
                sonTarihliAciklar = sonTarihli,
                saatDilimi = saatDilimi,
            )
        }
    }
}

/**
 * `arkaplan` yanıtındaki `gorevler` dizisini ayrıştırır ve `packages/core/src/gorev.ts` kurallarıyla
 * geciken/bugün özetini çıkarır (saf Kotlin; Android sınıfı kullanmaz, JVM'de birim testlidir).
 */
object Gorevler {
    const val VARSAYILAN_SAAT_DILIMI_AD = "Europe/Istanbul"
    val VARSAYILAN_SAAT_DILIMI: ZoneId = ZoneId.of(VARSAYILAN_SAAT_DILIMI_AD)
    val VARSAYILAN_GUN_BASLANGICI: LocalTime = LocalTime.of(4, 0)

    private val GUN_DESENI = Regex("^\\d{4}-\\d{2}-\\d{2}$")

    fun saatDilimiCoz(ad: String?): ZoneId {
        if (ad.isNullOrBlank()) return VARSAYILAN_SAAT_DILIMI
        return try {
            ZoneId.of(ad.trim())
        } catch (e: RuntimeException) {
            VARSAYILAN_SAAT_DILIMI
        }
    }

    /** `veri.gorevler` dizisini ayrıştırır; alan yoksa boş liste döner, bozuk satırlar atlanır. */
    fun ayristir(veri: JSONObject): List<Gorev> = ayristir(veri.optJSONArray("gorevler"))

    fun ayristir(dizi: JSONArray?): List<Gorev> {
        if (dizi == null) return emptyList()
        val sonuc = ArrayList<Gorev>(dizi.length())
        for (i in 0 until dizi.length()) {
            val satir = dizi.optJSONObject(i) ?: continue
            satirAyristir(satir)?.let { sonuc.add(it) }
        }
        return sonuc
    }

    private fun satirAyristir(o: JSONObject): Gorev? {
        val id = zorunluMetin(o, "id") ?: return null
        val baslik = zorunluMetin(o, "baslik") ?: return null
        val isAdi = istegeBagliMetin(o, "is_adi") ?: return null
        val gun = istegeBagliGun(o, "gun") ?: return null
        val hafta = istegeBagliGun(o, "hafta") ?: return null
        val sonTarih = istegeBagliZamanMs(o, "son_tarih") ?: return null
        val yapildi = istegeBagliZamanMs(o, "yapildi") ?: return null
        val olusturulduMetni = zorunluMetin(o, "olusturuldu") ?: return null
        val olusturulduMs = UyariHesabi.zamanMs(olusturulduMetni) ?: return null
        val tahminiDk = istegeBagliTamSayi(o, "tahmini_dk") ?: return null
        val zorluk = istegeBagliMetin(o, "zorluk") ?: return null
        val tekrar = istegeBagliMetin(o, "tekrar") ?: return null

        return Gorev(
            id = id,
            baslik = baslik,
            isAdi = isAdi.deger.orEmpty(),
            gun = gun.deger,
            hafta = hafta.deger,
            sonTarihMs = sonTarih.deger,
            tahminiDk = tahminiDk.deger,
            zorluk = zorluk.deger?.ifEmpty { null },
            tekrar = tekrar.deger?.ifEmpty { null },
            yapildiMs = yapildi.deger,
            olusturulduMs = olusturulduMs,
        )
    }

    /** İsteğe bağlı alan ayrıştırma sonucu: `null` dönüş bozuk satır anlamına gelir. */
    private class Alan<T>(val deger: T?)

    private fun zorunluMetin(o: JSONObject, alan: String): String? {
        if (o.isNull(alan)) return null
        val ham = o.opt(alan) as? String ?: return null
        val temiz = ham.trim()
        return temiz.ifEmpty { null }
    }

    private fun istegeBagliMetin(o: JSONObject, alan: String): Alan<String>? {
        if (o.isNull(alan)) return Alan(null)
        val ham = o.opt(alan) as? String ?: return null
        return Alan(ham.trim())
    }

    private fun istegeBagliGun(o: JSONObject, alan: String): Alan<LocalDate>? {
        if (o.isNull(alan)) return Alan(null)
        val ham = o.opt(alan) as? String ?: return null
        val temiz = ham.trim()
        if (temiz.isEmpty()) return Alan(null)
        if (!GUN_DESENI.matches(temiz)) return null
        return try {
            Alan(LocalDate.parse(temiz))
        } catch (e: DateTimeParseException) {
            null
        }
    }

    private fun istegeBagliZamanMs(o: JSONObject, alan: String): Alan<Long>? {
        if (o.isNull(alan)) return Alan(null)
        val ham = o.opt(alan) as? String ?: return null
        val temiz = ham.trim()
        if (temiz.isEmpty()) return Alan(null)
        val ms = UyariHesabi.zamanMs(temiz) ?: return null
        return Alan(ms)
    }

    private fun istegeBagliTamSayi(o: JSONObject, alan: String): Alan<Int>? {
        if (o.isNull(alan)) return Alan(null)
        val ham = o.opt(alan) as? Number ?: return null
        val d = ham.toDouble()
        if (!d.isFinite()) return null
        val n = ham.toInt()
        if (n.toDouble() != d) return null
        return Alan(n)
    }

    /** ISO-8601 haftasının pazartesi günü (`core/gun.ts` `haftaBaslangici`). */
    fun haftaBaslangici(gun: LocalDate): LocalDate = gun.minusDays((gun.dayOfWeek.value - 1).toLong())

    /** ISO-8601 haftasının pazar günü (`core/gun.ts` `haftaSonu`). */
    fun haftaSonu(gun: LocalDate): LocalDate = haftaBaslangici(gun).plusDays(6)

    private fun planGeciktiMi(gorev: Gorev, bugun: LocalDate, buHaftaBas: LocalDate, simdiMs: Long): Boolean {
        if (gorev.sonTarihMs != null && simdiMs >= gorev.sonTarihMs) return true
        if (gorev.gun != null && gorev.gun.isBefore(bugun)) return true
        if (gorev.hafta != null && gorev.hafta.isBefore(buHaftaBas)) return true
        return false
    }

    /** Bitmemiş görev gecikmiş mi (`core/gorev.ts` `gecikmeNedeni != null`). */
    fun gecikenMi(gorev: Gorev, bugun: LocalDate, simdiMs: Long): Boolean {
        if (gorev.yapildiMs != null) return false
        return planGeciktiMi(gorev, bugun, haftaBaslangici(bugun), simdiMs)
    }

    private fun planBolumu(
        gorev: Gorev,
        bugun: LocalDate,
        buHaftaBas: LocalDate,
        buHaftaSon: LocalDate,
        sonTarihGunu: LocalDate?,
    ): GorevBolumu {
        if (gorev.gun == bugun || (sonTarihGunu != null && !sonTarihGunu.isAfter(bugun))) {
            return GorevBolumu.BUGUN
        }
        if (
            gorev.hafta == buHaftaBas ||
            (gorev.gun != null && !gorev.gun.isAfter(buHaftaSon)) ||
            (sonTarihGunu != null && !sonTarihGunu.isAfter(buHaftaSon))
        ) {
            return GorevBolumu.HAFTA
        }
        return GorevBolumu.SONRA
    }

    /** `core/gorev.ts` `gorevBolumu` ile birebir aynı bölümleme kuralı. */
    fun bolum(
        gorev: Gorev,
        bugun: LocalDate,
        simdiMs: Long,
        gunBaslangici: LocalTime = VARSAYILAN_GUN_BASLANGICI,
        zone: ZoneId = VARSAYILAN_SAAT_DILIMI,
    ): GorevBolumu {
        val buHaftaBas = haftaBaslangici(bugun)
        val buHaftaSon = haftaSonu(bugun)
        val sonTarihGunu = gorev.sonTarihMs?.let { UyariHesabi.mantiksalGun(it, zone, gunBaslangici) }

        if (gorev.yapildiMs == null) {
            if (planGeciktiMi(gorev, bugun, buHaftaBas, simdiMs)) return GorevBolumu.GECIKEN
            return planBolumu(gorev, bugun, buHaftaBas, buHaftaSon, sonTarihGunu)
        }

        val yapildiGunu = UyariHesabi.mantiksalGun(gorev.yapildiMs, zone, gunBaslangici)
        if (gorev.gun == null && gorev.hafta == null && gorev.sonTarihMs == null) {
            return if (yapildiGunu.isBefore(buHaftaBas)) GorevBolumu.BITEN else GorevBolumu.SONRA
        }

        if (!planGeciktiMi(gorev, bugun, buHaftaBas, simdiMs)) {
            return planBolumu(gorev, bugun, buHaftaBas, buHaftaSon, sonTarihGunu)
        }

        // Son tarihi bugün olup saati geçmiş bitmiş görev gün sonuna dek 'bugun'da kalır.
        if (sonTarihGunu == bugun) return GorevBolumu.BUGUN
        if (!yapildiGunu.isBefore(bugun)) return GorevBolumu.BUGUN
        if (!yapildiGunu.isBefore(buHaftaBas)) return GorevBolumu.HAFTA
        return GorevBolumu.BITEN
    }

    /** `core/gorev.ts` `siraZamaniMs`: görevin en erken zaman damgası (gün/hafta bitişinden 1 ms önce). */
    internal fun siraZamaniMs(gorev: Gorev, gunBaslangici: LocalTime, zone: ZoneId): Long {
        var enErken = Long.MAX_VALUE
        if (gorev.sonTarihMs != null) {
            enErken = minOf(enErken, gorev.sonTarihMs)
        }
        if (gorev.gun != null) {
            enErken = minOf(enErken, UyariHesabi.duvarSaatiMs(gorev.gun.plusDays(1), gunBaslangici, zone) - 1L)
        }
        if (gorev.hafta != null) {
            val sonrakiGun = haftaSonu(gorev.hafta).plusDays(1)
            enErken = minOf(enErken, UyariHesabi.duvarSaatiMs(sonrakiGun, gunBaslangici, zone) - 1L)
        }
        return enErken
    }

    /** `veri` JSON nesnesinden ayarları ve görevleri okuyup özet çıkarır. */
    fun ozetle(veri: JSONObject, simdiMs: Long): GorevOzeti {
        val ayar = UyariHesabi.ayarlariOku(veri.optJSONObject("ayarlar"))
        return ozetle(ayristir(veri), simdiMs, ayar.gunBaslangici, ayar.zone)
    }

    /**
     * Görev listesinden widget ve hatırlatmalar için özet üretir:
     * - Sıra: önce gecikenler, sonra bugünün bitmemişleri; kendi içlerinde en erken zamana göre,
     *   eşitlikte `olusturulduMs`, sonra `id`.
     * - `biten` / `toplam`: bugünün bitenleri / (bugünün bitenleri + gecikenler + bugünün bitmemişleri).
     * - `sonTarihliAciklar`: son tarihi olan tüm bitmemiş görevler (yarınki 24 saat içi son tarihler dahil).
     */
    fun ozetle(
        gorevler: List<Gorev>,
        simdiMs: Long,
        gunBaslangici: LocalTime = VARSAYILAN_GUN_BASLANGICI,
        zone: ZoneId = VARSAYILAN_SAAT_DILIMI,
        // Gece taşması sürerken gösterilen gün dündür; çağıran `aktifGun` verir.
        bugun: LocalDate = UyariHesabi.mantiksalGun(simdiMs, zone, gunBaslangici),
    ): GorevOzeti {
        val saatDilimiAd = zone.id
        if (gorevler.isEmpty()) {
            return GorevOzeti(0, 0, emptyList(), emptyList(), saatDilimiAd)
        }

        val gecikenler = ArrayList<Gorev>()
        val bugunAciklar = ArrayList<Gorev>()
        var bugunBiten = 0
        val sonTarihliler = ArrayList<Gorev>()

        for (g in gorevler) {
            if (g.yapildiMs == null && g.sonTarihMs != null) {
                sonTarihliler.add(g)
            }
            when (bolum(g, bugun, simdiMs, gunBaslangici, zone)) {
                GorevBolumu.GECIKEN -> gecikenler.add(g)
                GorevBolumu.BUGUN -> {
                    if (g.yapildiMs == null) bugunAciklar.add(g) else bugunBiten += 1
                }
                GorevBolumu.HAFTA, GorevBolumu.SONRA, GorevBolumu.BITEN -> Unit
            }
        }

        val zamanOnbellegi = HashMap<String, Long>(gecikenler.size + bugunAciklar.size)
        val siralayici = Comparator<Gorev> { a, b ->
            val zA = zamanOnbellegi.getOrPut(a.id) { siraZamaniMs(a, gunBaslangici, zone) }
            val zB = zamanOnbellegi.getOrPut(b.id) { siraZamaniMs(b, gunBaslangici, zone) }
            if (zA != zB) return@Comparator zA.compareTo(zB)
            if (a.olusturulduMs != b.olusturulduMs) return@Comparator a.olusturulduMs.compareTo(b.olusturulduMs)
            a.id.compareTo(b.id)
        }
        gecikenler.sortWith(siralayici)
        bugunAciklar.sortWith(siralayici)

        val acikSatirlar = ArrayList<GorevSatiri>(gecikenler.size + bugunAciklar.size)
        for (g in gecikenler) {
            acikSatirlar.add(GorevSatiri(g.id, g.baslik, geciken = true, sonTarihMs = g.sonTarihMs))
        }
        for (g in bugunAciklar) {
            acikSatirlar.add(GorevSatiri(g.id, g.baslik, geciken = false, sonTarihMs = g.sonTarihMs))
        }

        sonTarihliler.sortWith(compareBy<Gorev>({ it.sonTarihMs!! }, { it.olusturulduMs }, { it.id }))
        val sonTarihSatirlari = sonTarihliler.map {
            GorevSonTarihi(id = it.id, baslik = it.baslik, sonTarihMs = it.sonTarihMs!!)
        }

        return GorevOzeti(
            biten = bugunBiten,
            toplam = bugunBiten + acikSatirlar.size,
            aciklar = acikSatirlar,
            sonTarihliAciklar = sonTarihSatirlari,
            saatDilimi = saatDilimiAd,
        )
    }
}

// ------------------------------------------------------------------ Hatırlatma karar mantığı (saf JVM)

enum class SonTarihEsigi(val kod: String, val sureMs: Long) {
    SAAT_24("24s", 24L * 60 * 60 * 1000),
    SAAT_3("3s", 3L * 60 * 60 * 1000),
}

enum class GorevBildirimTuru { GUN_OZETI, SON_TARIH }

/** Gösterilecek tek bir görev hatırlatma bildirimi (saf veri; Android bağımlılığı yok). */
data class GorevBildirimi(
    val tur: GorevBildirimTuru,
    val gorevId: String?,
    val esik: SonTarihEsigi?,
    val sonTarihMs: Long?,
    val baslik: String,
    val metin: String,
    /** Bildirim başarıyla gösterilince geçmişe işlenecek anahtarlar. */
    val isaretlenecekAnahtarlar: Set<String>,
)

/** Görev hatırlatmalarının tekrar bildirmeme geçmişi (Depo'da saklanır). */
interface GorevHatirlatmaGecmisi {
    fun gorevBildirildiMi(anahtar: String): Boolean
    fun gorevBildirildiIsaretle(anahtarlar: Collection<String>)

    /** Geçmiş gün özetlerini ve süresi dolmuş son tarih kayıtlarını temizler. */
    fun gorevGecmisiniTemizle(bugun: String, simdiMs: Long)
}

/**
 * Görev hatırlatmaları için Android'den bağımsız saf karar mantığı:
 * 1. Günün özeti: yerel saat 09:00–12:00 arasında günde bir kez, açık görev varsa ("Bugün N görev var" + ilk 3 başlık).
 * 2. Son tarih: bitmemiş görevin son tarihine <24 saat kala bir kez, <3 saat kala bir kez. 3 saat eşiğine ilk kez
 *    girilmişse 24 saat bildirimi ayrıca gönderilmez (ikisi de işaretlenir). Aynı görev + son tarih + eşik
 *    ikinci kez bildirilmez; son tarih değişirse yeniden bildirilir.
 * 3. Sessiz saatlerde (uyanık pencere dışında; varsayılan 00:00–08:00) ve 3 saatten eski önbellekle bildirim üretilmez.
 */
object GorevHatirlatmaKarari {
    const val OZET_EN_FAZLA_YAS_MS = 3L * 60 * 60 * 1000

    private val SABAH_BAS: LocalTime = LocalTime.of(9, 0)
    private val SABAH_BIT: LocalTime = LocalTime.of(12, 0)
    private val VARSAYILAN_UYANIK_BAS: LocalTime = LocalTime.of(8, 0)
    private const val OZET_EN_COK_BASLIK = 3
    private const val DAKIKA_MS = 60_000.0

    fun ozetAnahtari(gun: String): String = "ozet|$gun"

    fun sonTarihAnahtari(gorevId: String, sonTarihMs: Long, esik: SonTarihEsigi): String =
        "st|$gorevId|$sonTarihMs|${esik.kod}"

    /** Geçmiş kayıt hâlâ saklanmalı mı: bugünkü gün özeti veya henüz geçmemiş son tarih kayıtları. */
    fun kayitGecerliMi(anahtar: String, bugun: String, simdiMs: Long): Boolean {
        if (anahtar.startsWith("ozet|")) {
            return anahtar == ozetAnahtari(bugun)
        }
        if (anahtar.startsWith("st|")) {
            val parcalar = anahtar.split('|')
            if (parcalar.size != 4) return false
            val sonTarihMs = parcalar[2].toLongOrNull() ?: return false
            return sonTarihMs > simdiMs
        }
        return false
    }

    /**
     * Sessiz saat kontrolü: uyanık pencere (`uyanikBasMs..uyanikBitMs`) biliniyorsa pencere dışı sessizdir;
     * bilinmiyorsa varsayılan 00:00–08:00 arası sessiz sayılır.
     */
    fun sessizSaatMi(
        simdiMs: Long,
        uyanikBasMs: Long,
        uyanikBitMs: Long,
        zone: ZoneId = Gorevler.VARSAYILAN_SAAT_DILIMI,
    ): Boolean {
        if (uyanikBasMs > 0L && uyanikBitMs > uyanikBasMs) {
            return simdiMs < uyanikBasMs || simdiMs >= uyanikBitMs
        }
        val yerelSaat = Instant.ofEpochMilli(simdiMs).atZone(zone).toLocalTime()
        return yerelSaat.isBefore(VARSAYILAN_UYANIK_BAS)
    }

    fun ozetBasligi(acikSayisi: Int): String = "Bugün $acikSayisi görev var"

    fun ozetMetni(aciklar: List<GorevSatiri>): String =
        aciklar.take(OZET_EN_COK_BASLIK).joinToString(" · ") { it.baslik }

    fun sonTarihMetni(kalanMs: Long): String {
        val kalanDk = kalanMs.toDouble() / DAKIKA_MS
        return "Son tarihe ${Tempo.miktar(kalanDk, "dk")} kaldı"
    }

    fun karar(
        ozet: WidgetOzeti,
        simdiMs: Long,
        gecmis: GorevHatirlatmaGecmisi,
        zone: ZoneId = Gorevler.saatDilimiCoz(ozet.gorevOzeti.saatDilimi),
    ): List<GorevBildirimi> {
        if (ozet.hesapMs <= 0L || simdiMs - ozet.hesapMs > OZET_EN_FAZLA_YAS_MS) return emptyList()
        if (sessizSaatMi(simdiMs, ozet.uyanikBasMs, ozet.uyanikBitMs, zone)) return emptyList()

        val gorevOzeti = ozet.gorevOzeti
        val sonuc = ArrayList<GorevBildirimi>()

        val yerelSaat = Instant.ofEpochMilli(simdiMs).atZone(zone).toLocalTime()
        if (
            !yerelSaat.isBefore(SABAH_BAS) &&
            yerelSaat.isBefore(SABAH_BIT) &&
            gorevOzeti.aciklar.isNotEmpty()
        ) {
            val anahtar = ozetAnahtari(ozet.bugun)
            if (!gecmis.gorevBildirildiMi(anahtar)) {
                sonuc.add(
                    GorevBildirimi(
                        tur = GorevBildirimTuru.GUN_OZETI,
                        gorevId = null,
                        esik = null,
                        sonTarihMs = null,
                        baslik = ozetBasligi(gorevOzeti.aciklar.size),
                        metin = ozetMetni(gorevOzeti.aciklar),
                        isaretlenecekAnahtarlar = setOf(anahtar),
                    ),
                )
            }
        }

        for (gorev in gorevOzeti.sonTarihliAciklar) {
            val kalanMs = gorev.sonTarihMs - simdiMs
            if (kalanMs <= 0L || kalanMs >= SonTarihEsigi.SAAT_24.sureMs) continue

            val ulasilan = if (kalanMs < SonTarihEsigi.SAAT_3.sureMs) {
                listOf(SonTarihEsigi.SAAT_24, SonTarihEsigi.SAAT_3)
            } else {
                listOf(SonTarihEsigi.SAAT_24)
            }
            val enYuksek = ulasilan.last()
            if (gecmis.gorevBildirildiMi(sonTarihAnahtari(gorev.id, gorev.sonTarihMs, enYuksek))) {
                continue
            }
            val isaretlenecek = ulasilan
                .mapTo(LinkedHashSet()) { sonTarihAnahtari(gorev.id, gorev.sonTarihMs, it) }
            sonuc.add(
                GorevBildirimi(
                    tur = GorevBildirimTuru.SON_TARIH,
                    gorevId = gorev.id,
                    esik = enYuksek,
                    sonTarihMs = gorev.sonTarihMs,
                    baslik = gorev.baslik,
                    metin = sonTarihMetni(kalanMs),
                    isaretlenecekAnahtarlar = isaretlenecek,
                ),
            )
        }

        return sonuc
    }
}
