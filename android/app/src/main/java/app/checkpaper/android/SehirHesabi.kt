package app.checkpaper.android

import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import org.json.JSONArray
import org.json.JSONObject

/** Geçmişteki bir günün halkası: `tam`, `bronz`, `kalkan`, `yok` ya da `notr`. */
data class GecmisGunu(val tarih: String, val halka: String)

/**
 * Plan ekranının bir satırı.
 * `yer`: gün (`2027-01-02`), `geciken`, `hafta` (bu hafta içinde, günü belli değil) ya da `sonra`.
 * `tur`: `gorev`, `sinav` ya da `teslim`. `tarih`: biliniyorsa gün, yoksa boş.
 */
data class PlanSatiri(
    val baslik: String,
    val tur: String,
    val yer: String,
    val tarih: String = "",
    val saat: String = "",
    val dk: Int = 0,
    val bitti: Boolean = false,
) {
    fun json(): JSONObject = JSONObject()
        .put("baslik", baslik).put("tur", tur).put("yer", yer).put("tarih", tarih)
        .put("saat", saat).put("dk", dk).put("bitti", bitti)

    companion object {
        fun jsondan(o: JSONObject) = PlanSatiri(
            baslik = o.optString("baslik"),
            tur = o.optString("tur", "gorev"),
            yer = o.optString("yer", "sonra"),
            tarih = o.optString("tarih"),
            saat = o.optString("saat"),
            dk = o.optInt("dk", 0),
            bitti = o.optBoolean("bitti", false),
        )
    }
}

/** Bugünün işleri: açık ve biten görevler ile "en az" yönlü günlük hedefler. Limitler iş sayılmaz. */
data class GunIsi(val biten: Int, val toplam: Int) {
    val kalan: Int get() = toplam - biten
    val oran: Float get() = if (toplam == 0) 0f else biten.toFloat() / toplam
}

/** Gece şehri ekranlarının hesapları ve metinleri (saf Kotlin; Android sınıfı kullanmaz, birim testli). */
object SehirHesabi {
    /** Geçmiş binasındaki gün sayısı: 5 hafta. */
    const val GECMIS_GUN = 35
    const val PLAN_GUN = 7
    const val EN_COK_PLAN_SATIRI = 80

    /** Bugün ekranında bu kadar gün içindeki sınav ve teslimler gösterilir. */
    const val YAKLASAN_GUN = 14
    private const val EN_COK_YAKLASAN = 2
    private const val EN_COK_PENCERE = 15
    private const val GUN_PENCERESI = 6

    private val KISA_GUNLER = arrayOf("Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pz")
    private val KISA_AYLAR = arrayOf(
        "Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara",
    )
    private val SAAT = DateTimeFormatter.ofPattern("HH:mm")

    fun gunIsi(ozet: WidgetOzeti): GunIsi {
        val hedefler = ozet.kartlar.filter { it.yon == "en_az" }
        return GunIsi(
            biten = ozet.gorevOzeti.biten + hedefler.count { Tempo.tamamMi(it) },
            toplam = ozet.gorevOzeti.toplam + hedefler.size,
        )
    }

    /** Bugün ekranının tek büyük cevabı. */
    fun kalanMetni(isler: GunIsi): String = when {
        isler.toplam == 0 -> "Bugün boş"
        isler.kalan == 0 -> "Bugünlük bitti"
        isler.biten == 0 -> "Bugün ${isler.toplam} iş var"
        else -> "${isler.kalan} iş kaldı"
    }

    /** Son 7 günün binaları; bugünün binasında her pencere bir iş. */
    fun haftaSehri(ozet: WidgetOzeti, bugun: LocalDate): List<SehirGunu> {
        val halkalar = ozet.gecmis.associate { it.tarih to it.halka }
        return (PLAN_GUN - 1 downTo 0).map { geri ->
            val gun = bugun.minusDays(geri.toLong())
            if (geri == 0) {
                val isler = gunIsi(ozet)
                val pencere = isler.toplam.coerceAtMost(EN_COK_PENCERE)
                // Pencereye sığmayan işlerde oran korunur; her şey bitmeden son ışık yanmaz.
                val yanan = if (isler.toplam == 0) 0 else isler.biten * pencere / isler.toplam
                SehirGunu(kisaGun(gun), pencere, yanan, SehirRenk.ISIK, bugun = true)
            } else {
                val halka = halkalar[gun.toString()] ?: "notr"
                SehirGunu(
                    harf = kisaGun(gun),
                    pencere = if (halka == "notr") 0 else GUN_PENCERESI,
                    yanan = when (halka) {
                        "tam", "kalkan" -> GUN_PENCERESI
                        "bronz" -> GUN_PENCERESI / 2
                        else -> 0
                    },
                    renk = if (halka == "kalkan") SehirRenk.KALKAN else SehirRenk.ISIK,
                    bugun = false,
                )
            }
        }
    }

    fun seriMetni(ozet: WidgetOzeti): String =
        if (ozet.zincir == 0) "Seri bugün başlayabilir" else "${ozet.zincir} gün seri"

    /** Küçük widget: önce görevler (geciken en üstte), sonra bitmemiş ilk günlük hedef. */
    fun siradakiIs(ozet: WidgetOzeti): Pair<String, String> {
        val gorev = ozet.gorevOzeti.aciklar.firstOrNull()
        if (gorev != null) return (if (gorev.geciken) "Gecikti" else "Sırada") to gorev.baslik
        val hedef = ozet.kartlar.firstOrNull { it.yon == "en_az" && !Tempo.tamamMi(it) }
        if (hedef != null) return "Sırada" to hedef.baslik
        return "Bugün" to if (ozet.kartlar.isEmpty() && ozet.gorevOzeti.toplam == 0) "Boş" else "Hepsi bitti"
    }

    /**
     * Tek dokunuşla bitebilen hedef: yalnız elle işaretlenenler. Adım, ders gibi ölçülen hedeflerde
     * yanlış bir dokunuş ölçülen değeri ezeceği için onlar pencereden işaretlenir.
     */
    fun tekDokunuslaBiterMi(hedef: IsaretHedefi): Boolean =
        hedef.metrik == "manuel" && hedef.yon == "en_az" && hedef.bugunkuDeger == null

    fun tarihCoz(metin: String): LocalDate? = try {
        LocalDate.parse(metin)
    } catch (e: java.time.format.DateTimeParseException) {
        null
    }

    fun kisaGun(tarih: LocalDate): String = KISA_GUNLER[tarih.dayOfWeek.value - 1]

    fun kisaTarih(tarih: LocalDate): String = "${tarih.dayOfMonth} ${KISA_AYLAR[tarih.monthValue - 1]}"

    fun gunBasligi(tarih: LocalDate, bugun: LocalDate): String = when (tarih) {
        bugun -> "Bugün"
        bugun.plusDays(1) -> "Yarın"
        else -> PanoMetni.tarihMetni(tarih)
    }

    fun kacGun(tarih: LocalDate, bugun: LocalDate): String =
        when (val gun = java.time.temporal.ChronoUnit.DAYS.between(bugun, tarih)) {
            0L -> "bugün"
            1L -> "yarın"
            else -> "$gun gün"
        }

    fun turAdi(tur: String): String = if (tur == "teslim") "Teslim" else "Sınav"

    /** Yakındaki en çok iki sınav ya da teslim. */
    fun yaklasanlar(plan: List<PlanSatiri>, bugun: LocalDate): List<PlanSatiri> = plan
        .filter { it.tur != "gorev" && it.tarih.isNotEmpty() && it.tarih >= bugun.toString() }
        .filter { it.tarih <= bugun.plusDays(YAKLASAN_GUN.toLong()).toString() }
        .sortedBy { it.tarih }
        .take(EN_COK_YAKLASAN)

    fun hedefMetni(ozet: WidgetOzeti): String =
        if (ozet.kartlar.isEmpty()) {
            "Günlük hedef yok"
        } else {
            // Limitler ("en çok") gün bitmeden kesinleşmez, sayıya girmez.
            val hedefler = ozet.kartlar.filter { it.yon == "en_az" }
            if (hedefler.isEmpty()) "Yalnız limitler var" else "${hedefler.count { Tempo.tamamMi(it) }}/${hedefler.size} hedef tamam"
        }

    fun planMetni(plan: List<PlanSatiri>): String {
        val acik = plan.count { !it.bitti && it.yer != "sonra" }
        return if (acik == 0) "Önündeki 7 gün boş" else "7 günde $acik iş"
    }

    /** Görevler, sınavlar ve teslimler tek listede; gün gün gösterilecek sırada. */
    fun planla(
        gorevler: List<Gorev>,
        dersler: JSONArray?,
        bugun: LocalDate,
        simdiMs: Long,
        gunBaslangici: LocalTime = Gorevler.VARSAYILAN_GUN_BASLANGICI,
        zone: ZoneId = Gorevler.VARSAYILAN_SAAT_DILIMI,
    ): List<PlanSatiri> {
        val sonGun = bugun.plusDays((PLAN_GUN - 1).toLong())
        fun yer(gun: LocalDate): String = if (gun.isAfter(sonGun)) "sonra" else gun.toString()

        val satirlar = ArrayList<PlanSatiri>()
        for (i in 0 until (dersler?.length() ?: 0)) {
            val d = dersler?.optJSONObject(i) ?: continue
            if (d.isNull("tarih")) continue
            val ad = d.optString("ad").trim()
            val ms = UyariHesabi.zamanMs(d.optString("tarih")) ?: continue
            val an = Instant.ofEpochMilli(ms).atZone(zone)
            val gun = an.toLocalDate()
            if (ad.isEmpty() || gun.isBefore(bugun)) continue
            satirlar.add(
                PlanSatiri(
                    baslik = ad,
                    tur = if (d.optString("tur") == "teslim") "teslim" else "sinav",
                    yer = yer(gun),
                    tarih = gun.toString(),
                    saat = saatMetni(an.toLocalTime()),
                ),
            )
        }

        val gorevSatirlari = ArrayList<Pair<Long, PlanSatiri>>()
        for (g in gorevler) {
            val bolum = Gorevler.bolum(g, bugun, simdiMs, gunBaslangici, zone)
            if (bolum == GorevBolumu.BITEN) continue
            val sonTarihGunu = g.sonTarihMs?.let { UyariHesabi.mantiksalGun(it, zone, gunBaslangici) }
            val gun = g.gun ?: sonTarihGunu
            val bitti = g.yapildiMs != null
            val yer = when {
                bolum == GorevBolumu.GECIKEN -> "geciken"
                bitti && bolum == GorevBolumu.BUGUN -> bugun.toString()
                gun != null && gun.isBefore(bugun) -> continue
                gun != null -> yer(gun)
                bolum == GorevBolumu.HAFTA -> "hafta"
                bitti -> continue
                else -> "sonra"
            }
            val saat = g.sonTarihMs
                ?.takeIf { sonTarihGunu == gun }
                ?.let { saatMetni(Instant.ofEpochMilli(it).atZone(zone).toLocalTime()) }
                .orEmpty()
            gorevSatirlari.add(
                Gorevler.siraZamaniMs(g, gunBaslangici, zone) to PlanSatiri(
                    baslik = g.baslik,
                    tur = "gorev",
                    yer = yer,
                    tarih = gun?.toString().orEmpty(),
                    saat = saat,
                    dk = g.tahminiDk ?: 0,
                    bitti = bitti,
                ),
            )
        }
        gorevSatirlari.sortWith(compareBy({ it.second.bitti }, { it.first }, { it.second.baslik }))
        satirlar.sortBy { it.tarih }
        return (satirlar + gorevSatirlari.map { it.second }).take(EN_COK_PLAN_SATIRI)
    }

    /** Gün sonu (23:59) ve gün başı "saat verilmedi" demektir, yazılmaz. */
    /** Görev satırındaki saat, ayardaki saat dilimiyle; "saatsiz" son tarih boş metin. */
    fun gorevSaati(sonTarihMs: Long, saatDilimi: String?): String =
        saatMetni(Instant.ofEpochMilli(sonTarihMs).atZone(Gorevler.saatDilimiCoz(saatDilimi)).toLocalTime())

    private fun saatMetni(saat: LocalTime): String =
        if (saat == LocalTime.MIDNIGHT || (saat.hour == 23 && saat.minute == 59)) "" else SAAT.format(saat)

    /** Pazartesiden başlayan 5 hafta; kaydı olmayan gün boş metin, gelecek gün `null` halka taşır. */
    fun gecmisIzgarasi(gecmis: List<GecmisGunu>, bugun: LocalDate): List<String?> {
        val harita = gecmis.associate { it.tarih to it.halka }
        val bas = Gorevler.haftaBaslangici(bugun).minusDays((GECMIS_GUN - PLAN_GUN).toLong())
        return (0 until GECMIS_GUN).map { i ->
            val gun = bas.plusDays(i.toLong())
            if (gun.isAfter(bugun)) null else harita[gun.toString()].orEmpty()
        }
    }

    fun gecmisMetni(izgara: List<String?>): String {
        val tam = izgara.count { it == "tam" }
        val halkali = izgara.count { it == "tam" || it == "bronz" || it == "kalkan" }
        return "Son 5 haftada $halkali ışıklı gün, $tam tanesi tam"
    }
}
