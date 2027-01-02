package app.checkpaper.android

/**
 * Ekran genişliğine göre ana pano yerleşim kararı (saf JVM; Android sınıfı kullanmaz).
 * Telefonda (`< 600dp`) tek sütun, tablette (`>= 600dp`) iki sütun kullanılır.
 */
data class PanoYerlesimPlani(
    val ikiSutunluMu: Boolean,
    val maxGenislikDp: Int,
    val yatayBoslukDp: Int,
    val sutunArasiBoslukDp: Int,
    val solAgirlik: Float,
    val sagAgirlik: Float,
    val hedefKartlariCiftliMi: Boolean,
)

/** Büyük widget'ta alt görev bölümünün görünme ve satır planı (saf JVM; Android sınıfı kullanmaz). */
data class WidgetGorevPlani(
    val goster: Boolean,
    val gosterilenSatir: Int,
    val fazlaSatir: Int,
)

object PanoYerlesimi {
    /** Material 3 Medium / tablet eşiği: 600dp ve üstü iki sütunlu düzen. */
    const val TABLET_ESIK_DP = 600

    /** Geniş tablet yatay eşiği: sağ sütunda hedef kartlarını çiftli satırlara böler. */
    const val GENIS_TABLET_ESIK_DP = 840

    /** Büyük widget'ta hedefleri kırpmadan görev bölümünün açılması için en düşük yükseklik (dp). */
    const val WIDGET_GOREV_YUKSEKLIK_ESIK_DP = 200

    /** Widget görev bölümünde gösterilebilecek en çok görev satırı sayısı. */
    const val WIDGET_GOREV_EN_COK_SATIR = 3

    /**
     * Mevcut pencere genişliği (`screenWidthDp`) ve en küçük ekran genişliğine
     * (`smallestScreenWidthDp`) göre pano yerleşim planı üretir.
     */
    fun hesapla(genislikDp: Int, enKucukGenislikDp: Int = genislikDp): PanoYerlesimPlani {
        val guvenliGenislik = genislikDp.coerceAtLeast(0)
        val guvenliEnKucuk = enKucukGenislikDp.coerceAtLeast(0)

        if (guvenliGenislik < TABLET_ESIK_DP) {
            return PanoYerlesimPlani(
                ikiSutunluMu = false,
                maxGenislikDp = Int.MAX_VALUE,
                yatayBoslukDp = 16,
                sutunArasiBoslukDp = 0,
                solAgirlik = 1f,
                sagAgirlik = 0f,
                hedefKartlariCiftliMi = false,
            )
        }

        if (guvenliGenislik < GENIS_TABLET_ESIK_DP) {
            return PanoYerlesimPlani(
                ikiSutunluMu = true,
                maxGenislikDp = 960,
                yatayBoslukDp = 24,
                sutunArasiBoslukDp = 16,
                solAgirlik = 0.42f,
                sagAgirlik = 0.58f,
                hedefKartlariCiftliMi = false,
            )
        }

        val ciftli = guvenliEnKucuk >= TABLET_ESIK_DP || guvenliGenislik >= 960
        return PanoYerlesimPlani(
            ikiSutunluMu = true,
            maxGenislikDp = 1120,
            yatayBoslukDp = 32,
            sutunArasiBoslukDp = 20,
            solAgirlik = 0.38f,
            sagAgirlik = 0.62f,
            hedefKartlariCiftliMi = ciftli,
        )
    }

    /** Bir listeyi ikişerli satırlara böler; tek eleman kalırsa ikinci değer `null` olur. */
    fun <T> ciftliSatirlar(liste: List<T>): List<Pair<T, T?>> {
        if (liste.isEmpty()) return emptyList()
        val satirlar = ArrayList<Pair<T, T?>>((liste.size + 1) / 2)
        var i = 0
        while (i < liste.size) {
            val ilk = liste[i]
            val ikinci = if (i + 1 < liste.size) liste[i + 1] else null
            satirlar.add(ilk to ikinci)
            i += 2
        }
        return satirlar
    }

    /**
     * Widget boyutuna ve görev sayılarına göre alt görev bölümünün görünme ve satır kararı.
     * Küçük genişlikte (`WidgetMetni.kucukMu`), yeterli yükseklik yoksa (`< WIDGET_GOREV_YUKSEKLIK_ESIK_DP`),
     * ya da gösterilecek hiç görev yoksa (`toplamGorevSayisi <= 0`) görev bölümü açılmaz.
     */
    fun widgetGorevPlani(
        genislikDp: Int,
        yukseklikDp: Int,
        acikGorevSayisi: Int,
        toplamGorevSayisi: Int = acikGorevSayisi,
    ): WidgetGorevPlani {
        val toplam = toplamGorevSayisi.coerceAtLeast(0)
        val acik = acikGorevSayisi.coerceAtLeast(0)
        if (WidgetMetni.kucukMu(genislikDp) || yukseklikDp < WIDGET_GOREV_YUKSEKLIK_ESIK_DP || toplam == 0) {
            return WidgetGorevPlani(goster = false, gosterilenSatir = 0, fazlaSatir = 0)
        }
        val gosterilen = minOf(acik, WIDGET_GOREV_EN_COK_SATIR)
        val fazla = (acik - gosterilen).coerceAtLeast(0)
        return WidgetGorevPlani(goster = true, gosterilenSatir = gosterilen, fazlaSatir = fazla)
    }
}
