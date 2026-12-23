package app.checkpaper.android

import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.OffsetDateTime
import java.time.ZoneId
import org.json.JSONArray
import org.json.JSONObject

enum class TempoDurumu { YOLUNDA, GERIDE, YETISMEZ }

/** Bugünkü bir `en_cok` hedefin ölçümü. `degerDk` / `limitDk` dakika cinsindendir. */
data class HedefOlcumu(
    val hedefId: String,
    val baslik: String,
    val degerDk: Double,
    val limitDk: Double,
    val durum: TempoDurumu,
)

/**
 * `arkaplan` ucunun ham verisinden bugünkü `en_cok` (üst sınır) hedeflerin değerini hesaplar.
 *
 * Bu, `packages/core` hesabının (gün anahtarı, gün/gece penceresi, aralık birleşimi, manuel işaret,
 * sürüm seçimi, tempo) yalnızca bu bildirim için gereken küçük bir Kotlin karşılığıdır. İki taraf aynı
 * fixture dosyasıyla sınanır (`android/app/src/test/resources/uyari_vakalari.json`; core tarafı
 * `apps/wallpaper/src/veri/android-uyari.test.ts`), böylece sapma CI'da yakalanır.
 *
 * Kapsam: günlük, oturumdan hesaplanan `en_cok` hedefler. Haftalık ve `daily_metrics` tabanlı hedefler
 * için uyarı üretilmez.
 */
object UyariHesabi {
    /** `core/tempo.ts` içindeki `EN_COK_UYARI_ORANI`. */
    const val UYARI_ORANI = 0.8

    private const val DAKIKA_MS = 60_000L

    internal data class Kural(val kategori: String?, val uygulama: String?, val gece: Boolean)

    /** `core/metrikler.ts` oturum kuralları (`METRIK_KAYITLARI` + `EK_OTURUM_KURALLARI`). */
    internal val KURALLAR: Map<String, Kural> = mapOf(
        "ders_dk" to Kural("ders", null, false),
        "satranc_dk" to Kural("satranc", null, false),
        "sosyal_dk" to Kural("sosyal", null, false),
        "sosyal_medya_dk" to Kural("sosyal", null, false),
        "instagram_dk" to Kural(null, "instagram.com", false),
        "x_dk" to Kural(null, "x.com", false),
        "tiktok_dk" to Kural(null, "tiktok.com", false),
        "youtube_dk" to Kural(null, "youtube.com", false),
        "reddit_dk" to Kural(null, "reddit.com", false),
        "twitch_dk" to Kural(null, "twitch.tv", false),
        "sosyal_gece_dk" to Kural("sosyal", null, true),
    )

    /** `core/uygulamalar.ts` `kanonikUygulama`: paket adlarını alan adına indirger. */
    private val KANONIK: Map<String, String> = mapOf(
        "com.google.android.youtube" to "youtube.com",
        "com.instagram.android" to "instagram.com",
        "com.twitter.android" to "x.com",
        "com.zhiliaoapp.musically" to "tiktok.com",
    )

    fun kanonik(uygulama: String?): String? {
        val temiz = uygulama?.trim()?.lowercase().orEmpty()
        if (temiz.isEmpty()) return null
        return KANONIK[temiz] ?: temiz
    }

    internal class Dilim(val kategori: String, val uygulama: String?, val baslangicMs: Long, val bitisMs: Long)

    internal class Ayar(
        val zone: ZoneId,
        val gunBaslangici: LocalTime,
        val geceBaslangici: LocalTime,
        /** Gece taşması kuralının ilk günü (bkz. [GeceTasmasi]); `null` = kapalı. */
        val tasmaBaslangic: LocalDate? = null,
    )

    /** `core` `gunAnahtari`: gün sınırından önceki anlar bir önceki mantıksal güne yazılır. */
    fun mantiksalGun(simdiMs: Long, zone: ZoneId, gunBaslangici: LocalTime): LocalDate {
        val yerel = Instant.ofEpochMilli(simdiMs).atZone(zone)
        val takvim = yerel.toLocalDate()
        return if (yerel.toLocalTime().isBefore(gunBaslangici)) takvim.minusDays(1) else takvim
    }

    internal fun duvarSaatiMs(gun: LocalDate, saat: LocalTime, zone: ZoneId): Long =
        gun.atTime(saat).atZone(zone).toInstant().toEpochMilli()

    fun olc(veri: JSONObject, simdiMs: Long): List<HedefOlcumu> {
        val ayar = ayarlariOku(veri.optJSONObject("ayarlar"))
        val bugun = mantiksalGun(simdiMs, ayar.zone, ayar.gunBaslangici)
        val gunBas = duvarSaatiMs(bugun, ayar.gunBaslangici, ayar.zone)
        val gunBit = duvarSaatiMs(bugun.plusDays(1), ayar.gunBaslangici, ayar.zone)
        val geceBas = duvarSaatiMs(bugun, ayar.geceBaslangici, ayar.zone)

        val dilimler = bugunkuDilimler(veri.optJSONArray("sessions"), gunBas, gunBit)
        val surumler = veri.optJSONArray("goal_versions") ?: JSONArray()
        val isaretler = veri.optJSONArray("manual_marks") ?: JSONArray()
        val bugunMetni = bugun.toString()

        val sonuc = ArrayList<HedefOlcumu>()
        val hedefler = veri.optJSONArray("goals") ?: return sonuc
        for (i in 0 until hedefler.length()) {
            val hedef = hedefler.optJSONObject(i) ?: continue
            if (hedef.optString("periyot") != "gunluk" || hedef.optString("yon") != "en_cok") continue
            val kural = KURALLAR[hedef.optString("metrik")] ?: continue
            val hedefId = hedef.optString("id")

            val surum = gecerliSurum(surumler, hedefId, bugunMetni) ?: continue
            val bitis = if (hedef.isNull("bitis_tarihi")) "" else hedef.optString("bitis_tarihi")
            if (bitis.isNotEmpty() && bugunMetni > bitis) continue
            if (!aktifGunlerdeMi(surum.optJSONArray("aktif_gunler"), bugun)) continue

            val degerDk: Double = manuelDeger(isaretler, hedefId, bugunMetni)
                ?: oturumDegeriDk(dilimler, kural, gunBas, gunBit, geceBas)
                ?: continue

            val limit = surum.optDouble("tam_esik", Double.NaN)
            if (limit.isNaN()) continue
            sonuc.add(HedefOlcumu(hedefId, hedef.optString("baslik"), degerDk, limit, tempo(degerDk, limit)))
        }
        return sonuc
    }

    /** `core/tempo.ts` `en_cok` dalı: limitin %80'i turuncu, aşım kırmızı. */
    fun tempo(degerDk: Double, limitDk: Double): TempoDurumu = when {
        degerDk > limitDk -> TempoDurumu.YETISMEZ
        limitDk > 0 && degerDk >= limitDk * UYARI_ORANI -> TempoDurumu.GERIDE
        else -> TempoDurumu.YOLUNDA
    }

    internal fun ayarlariOku(ayarlar: JSONObject?): Ayar {
        fun metin(alan: String, varsayilan: String): String =
            ayarlar?.optString(alan).takeUnless { it.isNullOrEmpty() } ?: varsayilan
        return Ayar(
            zone = ZoneId.of(metin("saat_dilimi", "Europe/Istanbul")),
            gunBaslangici = LocalTime.parse(metin("gun_baslangici", "04:00")),
            geceBaslangici = LocalTime.parse(metin("gece_baslangici", "23:00")),
            tasmaBaslangic = ayarlar?.takeUnless { it.isNull("gece_tasmasi_baslangic") }
                ?.let { LocalDate.parse(it.getString("gece_tasmasi_baslangic")) },
        )
    }

    /** Bugünün penceresine kırpılmış, pozitif süreli oturum dilimleri (kategoriden bağımsız). */
    private fun bugunkuDilimler(oturumlar: JSONArray?, gunBas: Long, gunBit: Long): List<Dilim> {
        val liste = ArrayList<Dilim>()
        if (oturumlar == null) return liste
        for (i in 0 until oturumlar.length()) {
            val o = oturumlar.optJSONObject(i) ?: continue
            val bas = zamanMs(o.optString("baslangic")) ?: continue
            val bit = zamanMs(o.optString("bitis")) ?: continue
            val kesikBas = maxOf(bas, gunBas)
            val kesikBit = minOf(bit, gunBit)
            if (kesikBit <= kesikBas) continue
            val uygulama = if (o.isNull("uygulama")) null else kanonik(o.optString("uygulama"))
            liste.add(Dilim(o.optString("kategori"), uygulama, kesikBas, kesikBit))
        }
        return liste
    }

    internal fun zamanMs(metin: String): Long? = try {
        OffsetDateTime.parse(metin).toInstant().toEpochMilli()
    } catch (e: java.time.format.DateTimeParseException) {
        null
    }

    /** O gün hiç oturum telemetrisi yoksa `null` (core: veri yok); varsa eşleşenlerin birleşik süresi. */
    private fun oturumDegeriDk(dilimler: List<Dilim>, kural: Kural, gunBas: Long, gunBit: Long, geceBas: Long): Double? {
        if (dilimler.isEmpty()) return null
        val pencereBas = if (kural.gece) geceBas else gunBas
        val adaylar = ArrayList<LongArray>()
        for (d in dilimler) {
            if (kural.kategori != null && d.kategori != kural.kategori) continue
            if (kural.uygulama != null && d.uygulama != kural.uygulama) continue
            val bas = maxOf(d.baslangicMs, pencereBas)
            val bit = minOf(d.bitisMs, gunBit)
            if (bit > bas) adaylar.add(longArrayOf(bas, bit))
        }
        return birlesikSureMs(adaylar).toDouble() / DAKIKA_MS
    }

    /** Sıralar, örtüşen ve bitişik aralıkları birleştirir (core `araliklariBirlestir`). */
    fun birlesikSureMs(araliklar: List<LongArray>): Long {
        if (araliklar.isEmpty()) return 0L
        val sirali = araliklar.sortedWith(compareBy({ it[0] }, { it[1] }))
        var toplam = 0L
        var bas = sirali[0][0]
        var bit = sirali[0][1]
        for (k in 1 until sirali.size) {
            val a = sirali[k]
            if (a[0] <= bit) {
                if (a[1] > bit) bit = a[1]
            } else {
                toplam += bit - bas
                bas = a[0]
                bit = a[1]
            }
        }
        return toplam + (bit - bas)
    }

    private fun gecerliSurum(surumler: JSONArray, hedefId: String, gun: String): JSONObject? {
        var secilen: JSONObject? = null
        for (i in 0 until surumler.length()) {
            val s = surumler.optJSONObject(i) ?: continue
            if (s.optString("goal_id") != hedefId) continue
            val baslangic = s.optString("gecerli_baslangic")
            if (baslangic > gun) continue
            if (secilen == null || baslangic > secilen.optString("gecerli_baslangic")) secilen = s
        }
        return secilen
    }

    private fun aktifGunlerdeMi(gunler: JSONArray?, gun: LocalDate): Boolean {
        if (gunler == null) return false
        val bugun = gun.dayOfWeek.value
        for (i in 0 until gunler.length()) {
            if (gunler.optInt(i, -1) == bugun) return true
        }
        return false
    }

    private fun manuelDeger(isaretler: JSONArray, hedefId: String, gun: String): Double? {
        for (i in 0 until isaretler.length()) {
            val m = isaretler.optJSONObject(i) ?: continue
            if (m.optString("goal_id") == hedefId && m.optString("tarih") == gun) {
                val deger = m.optDouble("deger", Double.NaN)
                if (!deger.isNaN()) return deger
            }
        }
        return null
    }
}
