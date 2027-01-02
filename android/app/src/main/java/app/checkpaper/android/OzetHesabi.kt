package app.checkpaper.android

import java.text.NumberFormat
import java.time.LocalDate
import java.time.ZoneId
import java.util.Locale
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.min
import org.json.JSONArray
import org.json.JSONObject

/** Widget'ta bir günlük hedefin satırı. `oran` 0..100. */
data class WidgetKarti(
    val hedefId: String,
    val baslik: String,
    /** `core/kartDegeriBicimlendir` ile aynı biçim (ör. `7.340`, `<1`, `—`). */
    val degerMetni: String,
    val limitMetni: String,
    val birim: String,
    val yon: String,
    /** `tam`, `bronz` ya da `yok`. */
    val sonuc: String,
    val deger: Double?,
    val oran: Int,
    /** Bugün geçerli tam eşik (tempo ve "şimdi" satırı için). */
    val tamEsik: Double = 0.0,
    val metrik: String = "",
)

data class WidgetOzeti(
    val bugun: String,
    val zincir: Int,
    val hak: Int,
    val unvan: String,
    /** Son kapanan aktif gün kalkanla kapatıldıysa `true` ("kalkan kullanıldı" notu). */
    val kalkanKullanildi: Boolean,
    val kartlar: List<WidgetKarti>,
    val hesapMs: Long,
    /** Bugünün uyanık penceresi (tempo için); bilinmiyorsa 0 ve tüm mantıksal gün kullanılır. */
    val uyanikBasMs: Long = 0L,
    val uyanikBitMs: Long = 0L,
    /** Telefondan manuel tik atılabilecek hedefler (günlük + haftalık). */
    val isaretHedefleri: List<IsaretHedefi> = emptyList(),
    /** Widget ve hatırlatmalar için görev özeti (zinciri, halkayı ve kalkanı etkilemez). */
    val gorevOzeti: GorevOzeti = GorevOzeti.BOS,
    /** Son 5 haftanın gün halkaları (Geçmiş ekranı); eski günden yeniye. */
    val gecmis: List<GecmisGunu> = emptyList(),
    /** Önündeki günlerin görev, sınav ve teslimleri (Plan ekranı). */
    val plan: List<PlanSatiri> = emptyList(),
) {
    fun jsonMetni(): String {
        val dizi = JSONArray()
        for (k in kartlar) {
            dizi.put(
                JSONObject()
                    .put("hedefId", k.hedefId).put("baslik", k.baslik).put("degerMetni", k.degerMetni)
                    .put("limitMetni", k.limitMetni).put("birim", k.birim).put("yon", k.yon)
                    .put("sonuc", k.sonuc).put("oran", k.oran)
                    .put("tamEsik", k.tamEsik).put("metrik", k.metrik)
                    .also { o -> if (k.deger != null) o.put("deger", k.deger) },
            )
        }
        return JSONObject()
            .put("bugun", bugun).put("zincir", zincir).put("hak", hak).put("unvan", unvan)
            .put("kalkanKullanildi", kalkanKullanildi).put("hesapMs", hesapMs).put("kartlar", dizi)
            .put("uyanikBasMs", uyanikBasMs).put("uyanikBitMs", uyanikBitMs)
            .put("isaretHedefleri", JSONArray().also { d -> isaretHedefleri.forEach { d.put(it.json()) } })
            .put("gorevOzeti", gorevOzeti.json())
            .put("gecmis", JSONObject().also { o -> gecmis.forEach { o.put(it.tarih, it.halka) } })
            .put("plan", JSONArray().also { d -> plan.forEach { d.put(it.json()) } })
            .toString()
    }

    companion object {
        fun jsondan(metin: String?): WidgetOzeti? {
            if (metin.isNullOrEmpty()) return null
            return try {
                val o = JSONObject(metin)
                val dizi = o.getJSONArray("kartlar")
                val kartlar = (0 until dizi.length()).map { i ->
                    val k = dizi.getJSONObject(i)
                    WidgetKarti(
                        hedefId = k.getString("hedefId"),
                        baslik = k.getString("baslik"),
                        degerMetni = k.getString("degerMetni"),
                        limitMetni = k.getString("limitMetni"),
                        birim = k.getString("birim"),
                        yon = k.getString("yon"),
                        sonuc = k.getString("sonuc"),
                        deger = if (k.has("deger")) k.getDouble("deger") else null,
                        oran = k.getInt("oran"),
                        tamEsik = k.optDouble("tamEsik", 0.0),
                        metrik = k.optString("metrik", ""),
                    )
                }
                WidgetOzeti(
                    bugun = o.getString("bugun"),
                    zincir = o.getInt("zincir"),
                    hak = o.getInt("hak"),
                    unvan = o.getString("unvan"),
                    kalkanKullanildi = o.getBoolean("kalkanKullanildi"),
                    kartlar = kartlar,
                    hesapMs = o.getLong("hesapMs"),
                    uyanikBasMs = o.optLong("uyanikBasMs", 0L),
                    uyanikBitMs = o.optLong("uyanikBitMs", 0L),
                    isaretHedefleri = o.optJSONArray("isaretHedefleri")?.let { d ->
                        (0 until d.length()).map { IsaretHedefi.jsondan(d.getJSONObject(it)) }
                    } ?: emptyList(),
                    gorevOzeti = GorevOzeti.jsondan(o.optJSONObject("gorevOzeti")),
                    gecmis = o.optJSONObject("gecmis")?.let { g ->
                        g.keys().asSequence().map { GecmisGunu(it, g.optString(it)) }.sortedBy { it.tarih }.toList()
                    } ?: emptyList(),
                    plan = o.optJSONArray("plan")?.let { d ->
                        (0 until d.length()).mapNotNull { d.optJSONObject(it)?.let(PlanSatiri::jsondan) }
                    } ?: emptyList(),
                )
            } catch (e: org.json.JSONException) {
                null
            }
        }
    }
}

/**
 * Widget için günlük zincir ve bugünün kartları. `packages/core` hesabının (gün değeri çözümü, eşik
 * değerlendirme, günlük halka, zincir/kalkan, kilometre taşı, kart biçimi) Kotlin karşılığıdır; haftalık
 * hedefler widget'ta gösterilmez. Sapmayı `ozet_vakalari.json` fixture'ı yakalar (Kotlin testi +
 * `apps/wallpaper/src/veri/android-ozet.test.ts`; beklenenler core'dan üretilir).
 */
object OzetHesabi {
    private const val DAKIKA_MS = 60_000L
    private const val EN_COK_KALKAN_HAKKI = 2
    private const val KALKAN_KAZANMA = 7

    private val DK_METRIKLERI = setOf(
        "uyku_dk", "ders_dk", "satranc_dk", "sosyal_dk", "instagram_dk", "x_dk", "tiktok_dk", "youtube_dk",
        "sosyal_gece_dk", "sosyal_medya_dk", "reddit_dk", "twitch_dk",
    )

    private val SABIT_BIRIMLER = mapOf(
        "adim" to "adım", "satranc_oyun" to "oyun", "antrenman_sayisi" to "adet", "manuel" to "tik",
    )

    /** `core/metrikler.ts` `kaynakOnceligi`. */
    private val KAYNAK_ONCELIGI = mapOf(
        "adim" to listOf("health_connect"),
        "uyku_dk" to listOf("health_connect"),
        "satranc_oyun" to listOf("chess_com"),
        "antrenman_sayisi" to listOf("hevy"),
    )

    fun birim(metrik: String): String =
        if (metrik in DK_METRIKLERI) "dk" else SABIT_BIRIMLER[metrik] ?: "birim"

    private class Hedef(
        val id: String,
        val baslik: String,
        val metrik: String,
        val yon: String,
        val sira: Int,
        val goster: Boolean,
        val bitis: String,
        val surumler: List<Surum>,
    )

    private class Surum(val baslangic: String, val tam: Double, val bronz: Double?, val gunler: Set<Int>)

    private class Cozum(val deger: Double, val sureMs: Long?)

    fun hesapla(veri: JSONObject, simdiMs: Long): WidgetOzeti {
        val ayar = UyariHesabi.ayarlariOku(veri.optJSONObject("ayarlar"))
        val tasma = geceTasmasi(veri.optJSONArray("sessions"), ayar)
        val bugun = tasma.aktifGun(simdiMs)
        val hedefler = hedefleriOku(veri).filter { it.surumler.isNotEmpty() }
        val gunluk = hedefler
        val manuel = manuelIsaretler(veri.optJSONArray("manual_marks"))
        val metrikler = gunlukMetrikler(veri.optJSONArray("daily_metrics"))
        val dilimler = gunlereDilimle(veri.optJSONArray("sessions"), ayar, tasma)

        fun cozum(hedef: Hedef, gun: LocalDate): Cozum? {
            val dk = hedef.metrik in DK_METRIKLERI
            val m = manuel["${hedef.id}|$gun"]
            if (m != null) return Cozum(m, if (dk) Math.round(m * DAKIKA_MS) else null)

            val kural = UyariHesabi.KURALLAR[hedef.metrik]
            if (kural != null) {
                val gunDilimleri = dilimler[gun]
                if (gunDilimleri != null) {
                    // Dilimler gün penceresine zaten kırpılı (ders/satranç taşan gecede 04:00'ü geçebilir);
                    // yalnızca gece kuralı ek kırpma ister.
                    val pencereBas = if (kural.gece) {
                        UyariHesabi.duvarSaatiMs(gun, ayar.geceBaslangici, ayar.zone)
                    } else {
                        Long.MIN_VALUE
                    }
                    val adaylar = ArrayList<LongArray>()
                    for (d in gunDilimleri) {
                        if (kural.kategori != null && d.kategori != kural.kategori) continue
                        if (kural.uygulama != null && d.uygulama != kural.uygulama) continue
                        val bas = maxOf(d.baslangicMs, pencereBas)
                        val bit = d.bitisMs
                        if (bit > bas) adaylar.add(longArrayOf(bas, bit))
                    }
                    val ms = UyariHesabi.birlesikSureMs(adaylar)
                    return Cozum(ms.toDouble() / DAKIKA_MS, ms)
                }
            }

            val d = oncelikliMetrik(hedef.metrik, metrikler["${hedef.metrik}|$gun"]) ?: return null
            return Cozum(d, if (dk) Math.round(d * DAKIKA_MS) else null)
        }

        fun sonuc(hedef: Hedef, surum: Surum, c: Cozum?): String {
            if (c == null) return "yok"
            if (c.sureMs != null) {
                val tam = Math.round(surum.tam * DAKIKA_MS)
                val bronz = surum.bronz?.let { Math.round(it * DAKIKA_MS) }
                return esik(hedef.yon, c.sureMs.toDouble(), tam.toDouble(), bronz?.toDouble())
            }
            return esik(hedef.yon, c.deger, surum.tam, surum.bronz)
        }

        // Günlük halkalar (core `gunHalkasi`): aktif hedef yoksa nötr, biri boşsa boş, bronz varsa bronz.
        fun halka(gun: LocalDate): String {
            var aktif = 0
            var bronzVar = false
            for (h in gunluk) {
                val surum = gecerliSurum(h, gun.toString()) ?: continue
                if (!aktifMi(h, surum, gun)) continue
                aktif += 1
                when (sonuc(h, surum, cozum(h, gun))) {
                    "yok" -> return "yok"
                    "bronz" -> bronzVar = true
                }
            }
            return if (aktif == 0) "notr" else if (bronzVar) "bronz" else "tam"
        }

        val bugunMetni = bugun.toString()
        val enErken = gunluk.mapNotNull { h -> h.surumler.minOfOrNull { it.baslangic } }
            .filter { it <= bugunMetni }.minOrNull()

        // Zincir (core `zincirHesapla`)
        var hak = 0
        var blok = 0
        var uzunluk = 0
        var oncekiHalkali = false
        var sonKapaliAktifGun: LocalDate? = null
        var sonKapaliKalkan = false
        val gecmis = ArrayList<GecmisGunu>()
        val gecmisBasi = bugun.minusDays(SehirHesabi.GECMIS_GUN.toLong())
        if (enErken != null) {
            var gun = LocalDate.parse(enErken)
            while (!gun.isAfter(bugun)) {
                var h = halka(gun)
                val bugunMu = gun == bugun
                if (h != "notr") {
                    if (bugunMu && h == "yok") {
                        // Gün sürüyor: zinciri kırmaz, kalkan harcamaz.
                    } else {
                        var kalkan = false
                        if (h == "yok") {
                            if (hak >= 1 && oncekiHalkali) {
                                h = "kalkan"
                                kalkan = true
                                hak -= 1
                            } else {
                                uzunluk = 0
                                blok = 0
                                oncekiHalkali = false
                            }
                        }
                        if (h != "yok") {
                            if (h == "tam") {
                                blok += 1
                                if (blok == KALKAN_KAZANMA) {
                                    hak = min(EN_COK_KALKAN_HAKKI, hak + 1)
                                    blok = 0
                                }
                            } else {
                                blok = 0
                            }
                            uzunluk += 1
                            oncekiHalkali = true
                        }
                        if (!bugunMu) {
                            sonKapaliAktifGun = gun
                            sonKapaliKalkan = kalkan
                        }
                    }
                }
                if (gun.isAfter(gecmisBasi)) gecmis.add(GecmisGunu(gun.toString(), h))
                gun = gun.plusDays(1)
            }
        }
        // `kalkanNotu` core: son kapanan aktif günün durumu `kalkan` mı. (Zincir kırıksa 'yok' kalır.)
        val kalkanNotu = sonKapaliAktifGun != null && sonKapaliKalkan

        val pencere = uyanikPenceresi(veri.optJSONObject("ayarlar"), bugun, ayar)

        // Bugünün kartları (core `gunlukKartlariHesapla`), arka planda gösterilecek olanlar.
        val kartlar = ArrayList<WidgetKarti>()
        for (h in gunluk.sortedWith(compareBy({ it.sira }, { it.id }))) {
            val surum = gecerliSurum(h, bugunMetni) ?: continue
            if (!aktifMi(h, surum, bugun)) continue
            if (!h.goster) continue
            val c = cozum(h, bugun)
            val sonucu = sonuc(h, surum, c)
            kartlar.add(
                WidgetKarti(
                    hedefId = h.id,
                    baslik = h.baslik,
                    degerMetni = degerMetni(h, surum, c),
                    limitMetni = sayi(surum.tam),
                    birim = birim(h.metrik),
                    yon = h.yon,
                    sonuc = sonucu,
                    deger = c?.deger,
                    oran = oran(h.yon, c?.deger, surum.tam),
                    tamEsik = surum.tam,
                    metrik = h.metrik,
                ),
            )
        }

        val gorevler = Gorevler.ayristir(veri)
        return WidgetOzeti(
            bugun = bugunMetni,
            zincir = uzunluk,
            hak = hak,
            unvan = unvan(uzunluk),
            kalkanKullanildi = kalkanNotu,
            kartlar = kartlar,
            hesapMs = simdiMs,
            uyanikBasMs = pencere.first,
            uyanikBitMs = pencere.second,
            isaretHedefleri = Isaretler.hedefleriOku(veri, bugunMetni),
            gorevOzeti = Gorevler.ozetle(gorevler, simdiMs, ayar.gunBaslangici, ayar.zone, bugun),
            gecmis = gecmis,
            plan = SehirHesabi.planla(
                gorevler, veri.optJSONArray("dersler"), bugun, simdiMs, ayar.gunBaslangici, ayar.zone,
            ),
        )
    }

    // ------------------------------------------------------------------ Kurallar

    /**
     * `core/tempo.ts` `gunIlerlemesi` penceresi: uyanık saatler mantıksal güne göre yorumlanır
     * (gün sınırından önceki saatler ertesi takvim gününe düşer, `24:00` gece yarısıdır). Ayar
     * tutarsızsa tüm mantıksal gün döner.
     */
    internal fun uyanikPenceresi(ayarlar: JSONObject?, bugun: LocalDate, ayar: UyariHesabi.Ayar): Pair<Long, Long> {
        fun metin(alan: String, varsayilan: String): String =
            ayarlar?.optString(alan).takeUnless { it.isNullOrEmpty() } ?: varsayilan
        val gunBas = UyariHesabi.duvarSaatiMs(bugun, ayar.gunBaslangici, ayar.zone)
        val gunBit = UyariHesabi.duvarSaatiMs(bugun.plusDays(1), ayar.gunBaslangici, ayar.zone)
        fun an(saat: String, bitisMi: Boolean): Long? = try {
            if (saat.startsWith("24:")) {
                UyariHesabi.duvarSaatiMs(bugun.plusDays(1), java.time.LocalTime.MIDNIGHT, ayar.zone)
            } else {
                val t = java.time.LocalTime.parse(saat.take(5))
                val sonraki = if (bitisMi) !t.isAfter(ayar.gunBaslangici) else t.isBefore(ayar.gunBaslangici)
                UyariHesabi.duvarSaatiMs(if (sonraki) bugun.plusDays(1) else bugun, t, ayar.zone)
            }
        } catch (e: java.time.format.DateTimeParseException) {
            null
        }
        val bas = an(metin("uyanik_baslangic", "08:00"), false)
        val bit = an(metin("uyanik_bitis", "24:00"), true)
        return if (bas != null && bit != null && bit > bas) bas to bit else gunBas to gunBit
    }

    /** core `kilometreTasi` unvanı. */
    fun unvan(uzunluk: Int): String = when {
        uzunluk < 7 -> "Başlangıç"
        uzunluk < 14 -> "Haftalık Zincir"
        uzunluk < 30 -> "Gümüş Zincir"
        uzunluk < 60 -> "Altın Zincir"
        else -> "Efsane Zincir"
    }

    /** core `esikDegerlendir`. */
    private fun esik(yon: String, deger: Double, tam: Double, bronz: Double?): String =
        if (yon == "en_az") {
            when {
                deger >= tam -> "tam"
                bronz != null && deger >= bronz -> "bronz"
                else -> "yok"
            }
        } else {
            when {
                deger <= tam -> "tam"
                bronz != null && deger <= bronz -> "bronz"
                else -> "yok"
            }
        }

    private fun oran(yon: String, deger: Double?, tam: Double): Int {
        val d = deger ?: 0.0
        val o = if (tam <= 0) (if (yon == "en_cok") (if (d > 0) 1.0 else 0.0) else 1.0) else d / tam
        return (o.coerceIn(0.0, 1.0) * 100).toInt()
    }

    private fun gecerliSurum(h: Hedef, gun: String): Surum? {
        var secilen: Surum? = null
        for (s in h.surumler) {
            if (s.baslangic <= gun && (secilen == null || s.baslangic > secilen.baslangic)) secilen = s
        }
        return secilen
    }

    private fun aktifMi(h: Hedef, s: Surum, gun: LocalDate): Boolean {
        if (h.bitis.isNotEmpty() && gun.toString() > h.bitis) return false
        return gun.dayOfWeek.value in s.gunler
    }

    /** core `oncelikliMetrikDegeri`. */
    private fun oncelikliMetrik(metrik: String, adaylar: List<Pair<String, Double>>?): Double? {
        if (adaylar.isNullOrEmpty()) return null
        if (adaylar.size == 1) return adaylar[0].second
        for (kaynak in KAYNAK_ONCELIGI[metrik].orEmpty()) {
            adaylar.firstOrNull { it.first == kaynak }?.let { return it.second }
        }
        return adaylar.minByOrNull { it.first }?.second
    }

    // ------------------------------------------------------------------ Biçim

    private val trSayi: NumberFormat
        get() = NumberFormat.getNumberInstance(Locale.forLanguageTag("tr-TR")).apply {
            maximumFractionDigits = 3
        }

    fun sayi(deger: Double): String = trSayi.format(deger)

    private fun tekOndalik(deger: Double): String =
        trSayi.apply { maximumFractionDigits = 1 }.format(deger)

    /** core `kartDegeriBicimlendir`. */
    private fun degerMetni(h: Hedef, surum: Surum, c: Cozum?): String {
        if (c == null) return "—"
        if (birim(h.metrik) != "dk") return sayi(c.deger)
        val ms = Math.round((c.sureMs ?: Math.round(c.deger * DAKIKA_MS)).toDouble())
        if (ms <= 0) return "0"
        val tamSayiEsik = surum.tam == floor(surum.tam) && (surum.bronz == null || surum.bronz == floor(surum.bronz))
        if (tamSayiEsik) {
            if (ms < DAKIKA_MS) return "<1"
            val dk = if (h.yon == "en_az") floor(ms.toDouble() / DAKIKA_MS) else ceil(ms.toDouble() / DAKIKA_MS)
            return sayi(dk)
        }
        val ondaBir = DAKIKA_MS / 10.0
        if (h.yon == "en_az") {
            if (ms < ondaBir) return "<0,1"
            return tekOndalik(floor(ms / ondaBir) / 10)
        }
        return tekOndalik(ceil(ms / ondaBir) / 10)
    }

    // ------------------------------------------------------------------ Ayrıştırma

    /** Yalnızca günlük hedefler okunur (haftalık hedefler widget'ta gösterilmez). */
    private fun hedefleriOku(veri: JSONObject): List<Hedef> {
        val surumler = HashMap<String, MutableList<Surum>>()
        val sd = veri.optJSONArray("goal_versions") ?: JSONArray()
        for (i in 0 until sd.length()) {
            val s = sd.optJSONObject(i) ?: continue
            val gunlerDizi = s.optJSONArray("aktif_gunler") ?: JSONArray()
            val gunler = (0 until gunlerDizi.length()).map { gunlerDizi.optInt(it, -1) }.toSet()
            surumler.getOrPut(s.optString("goal_id")) { ArrayList() }.add(
                Surum(
                    baslangic = s.optString("gecerli_baslangic"),
                    tam = s.optDouble("tam_esik", 0.0),
                    bronz = if (s.isNull("bronz_esik")) null else s.optDouble("bronz_esik"),
                    gunler = gunler,
                ),
            )
        }
        val liste = ArrayList<Hedef>()
        val hd = veri.optJSONArray("goals") ?: return liste
        for (i in 0 until hd.length()) {
            val g = hd.optJSONObject(i) ?: continue
            val id = g.optString("id")
            if (g.optString("periyot") != "gunluk") continue
            liste.add(
                Hedef(
                    id = id,
                    baslik = g.optString("baslik"),
                    metrik = g.optString("metrik"),
                    yon = g.optString("yon"),
                    sira = g.optInt("sira"),
                    goster = g.optBoolean("arkaplanda_goster", false),
                    bitis = if (g.isNull("bitis_tarihi")) "" else g.optString("bitis_tarihi"),
                    surumler = surumler[id] ?: emptyList(),
                ),
            )
        }
        return liste
    }

    private fun manuelIsaretler(dizi: JSONArray?): Map<String, Double> {
        val harita = HashMap<String, Double>()
        if (dizi == null) return harita
        for (i in 0 until dizi.length()) {
            val m = dizi.optJSONObject(i) ?: continue
            val deger = m.optDouble("deger", Double.NaN)
            if (!deger.isNaN()) harita["${m.optString("goal_id")}|${m.optString("tarih")}"] = deger
        }
        return harita
    }

    private fun gunlukMetrikler(dizi: JSONArray?): Map<String, List<Pair<String, Double>>> {
        val harita = HashMap<String, MutableList<Pair<String, Double>>>()
        if (dizi == null) return harita
        for (i in 0 until dizi.length()) {
            val m = dizi.optJSONObject(i) ?: continue
            val deger = m.optDouble("deger", Double.NaN)
            if (deger.isNaN()) continue
            harita.getOrPut("${m.optString("metrik")}|${m.optString("tarih")}") { ArrayList() }
                .add(m.optString("kaynak") to deger)
        }
        return harita
    }

    /** Ders oturumlarından o gecelerin çalışma sınırlarını kurar (kural kapalıysa hep gün başlangıcı). */
    internal fun geceTasmasi(oturumlar: JSONArray?, ayar: UyariHesabi.Ayar): GeceTasmasi {
        val dersler = ArrayList<LongArray>()
        if (oturumlar != null && ayar.tasmaBaslangic != null) {
            for (i in 0 until oturumlar.length()) {
                val o = oturumlar.optJSONObject(i) ?: continue
                if (o.optString("kategori") != "ders") continue
                val bas = UyariHesabi.zamanMs(o.optString("baslangic")) ?: continue
                val bit = UyariHesabi.zamanMs(o.optString("bitis")) ?: continue
                dersler.add(longArrayOf(bas, bit))
            }
        }
        return GeceTasmasi(ayar, dersler)
    }

    /**
     * core `oturumlariGunlereDilimle`: oturumlar mantıksal gün sınırlarında bölünür. Ders ve satranç
     * gece taşması sınırını, diğer kategoriler her zaman gün başlangıcını kullanır.
     */
    internal fun gunlereDilimle(
        oturumlar: JSONArray?,
        ayar: UyariHesabi.Ayar,
        tasma: GeceTasmasi,
    ): Map<LocalDate, List<UyariHesabi.Dilim>> {
        val harita = HashMap<LocalDate, MutableList<UyariHesabi.Dilim>>()
        if (oturumlar == null) return harita
        val zone: ZoneId = ayar.zone
        for (i in 0 until oturumlar.length()) {
            val o = oturumlar.optJSONObject(i) ?: continue
            val bas = UyariHesabi.zamanMs(o.optString("baslangic")) ?: continue
            val bit = UyariHesabi.zamanMs(o.optString("bitis")) ?: continue
            if (bit <= bas) continue
            val uygulama = if (o.isNull("uygulama")) null else UyariHesabi.kanonik(o.optString("uygulama"))
            val kategori = o.optString("kategori")
            val calisma = GeceTasmasi.uyanKategori(kategori)
            var gun = UyariHesabi.mantiksalGun(bas, zone, ayar.gunBaslangici)
            // Sınır yalnızca ileri kayar: 04:00'ten sonra başlayan ders de bir önceki güne düşebilir.
            if (calisma) gun = gun.minusDays(1)
            val son = UyariHesabi.mantiksalGun(bit - 1, zone, ayar.gunBaslangici)
            while (!gun.isAfter(son)) {
                val pb = if (calisma) tasma.sinirMs(gun) else UyariHesabi.duvarSaatiMs(gun, ayar.gunBaslangici, zone)
                val pe = if (calisma) tasma.sinirMs(gun.plusDays(1))
                else UyariHesabi.duvarSaatiMs(gun.plusDays(1), ayar.gunBaslangici, zone)
                val kb = maxOf(bas, pb)
                val ke = min(bit, pe)
                if (ke > kb) {
                    harita.getOrPut(gun) { ArrayList() }
                        .add(UyariHesabi.Dilim(kategori, uygulama, kb, ke))
                }
                gun = gun.plusDays(1)
            }
        }
        return harita
    }
}
