package app.checkpaper.android

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.view.View
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/** Gece şehri renkleri; panelin `index.css` dosyasındaki değerlerle aynıdır. */
object SehirRenk {
    const val GOK = 0xFF12305A.toInt()
    const val BINA = 0xFF0C2546.toInt()
    const val SONUK = 0xFF1F4577.toInt()
    const val ISIK = 0xFFFFCF3F.toInt()
    const val BRONZ = 0xFF8C6A35.toInt()
    const val KALKAN = 0xFF7FA6D8.toInt()
    const val MERCAN = 0xFFFF7A6B.toInt()
    const val AY = 0xFFFFE9AD.toInt()
    const val AY_KARANLIK = 0xFF1D4A83.toInt()
    const val YILDIZ = 0xFF7FA6D8.toInt()
    const val MUREKKEP = 0xFF1B1400.toInt()
    const val SOLUK = 0xFFA9C4E6.toInt()

    /** Hedef renkleri; mercan yok, o yalnız uyarıdır. */
    val HEDEFLER: List<Int> = listOf(
        ISIK, 0xFF6CC3B5.toInt(), 0xFF7FB0EA.toInt(), 0xFFF5BD58.toInt(),
        0xFF7FD6C8.toInt(), 0xFFA9CDFB.toInt(), 0xFFFFE08A.toInt(), 0xFFD3E6FF.toInt(),
    )

    fun halkaRengi(halka: String): Int = when (halka) {
        "tam" -> ISIK
        "bronz" -> BRONZ
        "kalkan" -> KALKAN
        else -> SONUK
    }
}

private const val UZAK_TABAN = 742f
private val UZAK_ARKA = floatArrayOf(
    417f, 43f, 476f, 115f, 375f, 176f, 432f, 252f, 418f, 330f, 415f, 372f, 376f, 410f, 459f, 478f,
    463f, 551f, 401f, 601f, 423f, 669f, 432f, 742f, 411f, 805f, 463f, 852f, 473f, 930f, 443f, 1001f,
)
private val UZAK_ON = floatArrayOf(
    477f, 65f, 537f, 128f, 571f, 185f, 444f, 252f, 552f, 327f, 562f, 394f, 475f, 486f, 457f, 542f,
    464f, 634f, 529f, 690f, 559f, 751f, 539f, 804f, 556f, 882f, 474f, 977f,
)

/**
 * Uzak binaların çizgisi. Noktalar `y, x, y, x, …`: bir yükseklikte ilerle, sonra sıradaki yüksekliğe geç.
 * Geniş ekranda çizim bitince baştan tekrar eder.
 */
private fun uzakBinalar(yol: Path, noktalar: FloatArray, w: Float, h: Float, olcekX: Float, olcekY: Float) {
    yol.reset()
    yol.moveTo(0f, h)
    var x = 0f
    var i = 0
    while (x < w) {
        val y = h - (UZAK_TABAN - noktalar[i]) * olcekY
        yol.lineTo(x, y)
        val onceki = if (i == 0) 0f else noktalar[i - 1]
        x += max(noktalar[i + 1] - onceki, 8f) * olcekX
        yol.lineTo(min(x, w), y)
        i = (i + 2) % noktalar.size
    }
    yol.lineTo(w, h)
    yol.close()
}

/**
 * Sayfanın dibine oturan şehir; paneldeki `Sehir.tsx` ile aynı çizim. Kaydırılan içeriğin son parçasıdır:
 * kısa sayfada menünün üstünde durur, uzun sayfada kartların arasından parça parça görünmez.
 */
class SehirTabaniGorunumu(context: Context) : View(context) {
    private val boya = Paint(Paint.ANTI_ALIAS_FLAG)
    private val arka = Path()
    private val on = Path()
    private val yogunluk = resources.displayMetrics.density
    private var olcek = 1f

    init {
        importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
    }

    override fun onSizeChanged(w: Int, h: Int, eskiW: Int, eskiH: Int) {
        olcek = max(0.73f * yogunluk, w / CIZIM_ENI)
        uzakBinalar(arka, UZAK_ARKA, w.toFloat(), h.toFloat(), olcek, olcek * UZAK_BASIKLIK)
        uzakBinalar(on, UZAK_ON, w.toFloat(), h.toFloat(), olcek, olcek * UZAK_BASIKLIK)
    }

    override fun onDraw(canvas: Canvas) {
        boya.color = Tema.SEHIR.dagArka
        canvas.drawPath(arka, boya)
        boya.color = Tema.SEHIR.dagOn
        canvas.drawPath(on, boya)

        val h = height.toFloat()
        val sol = (width - CIZIM_ENI * olcek) / 2
        for (b in 0 until BINALAR.size / 3) {
            val x = BINALAR[b * 3]
            val en = BINALAR[b * 3 + 1]
            val boy = BINALAR[b * 3 + 2]
            boya.color = GOVDE
            canvas.drawRect(sol + x * olcek, h - boy * olcek, sol + (x + en) * olcek, h, boya)
            val sutun = ((en - 14) / ADIM_X).toInt()
            val kenar = (en - (sutun * ADIM_X - (ADIM_X - PENCERE_EN))) / 2
            for (s in 0 until sutun) {
                var k = 0
                while (14 + k * ADIM_Y + PENCERE_BOY < boy - 8) {
                    boya.color = if ((b * 5 + s * 3 + k * 7) % 8 == 0) SehirRenk.ISIK else SehirRenk.SONUK
                    val px = sol + (x + kenar + s * ADIM_X) * olcek
                    val py = h - (boy - 14 - k * ADIM_Y) * olcek
                    canvas.drawRect(px, py, px + PENCERE_EN * olcek, py + PENCERE_BOY * olcek, boya)
                    k++
                }
            }
        }
        boya.color = ZEMIN_CIZGISI
        canvas.drawRect(0f, h - 3 * yogunluk, width.toFloat(), h, boya)
    }

    companion object {
        const val YUKSEKLIK_DP = 172

        private const val CIZIM_ENI = 1360f
        private const val UZAK_BASIKLIK = 0.62f
        private const val PENCERE_EN = 10f
        private const val PENCERE_BOY = 13f
        private const val ADIM_X = 18f
        private const val ADIM_Y = 23f
        private const val GOVDE = 0xFF0A203D.toInt()
        private const val ZEMIN_CIZGISI = 0xFF24508C.toInt()

        /** Soldan uzaklık, genişlik, yükseklik. */
        private val BINALAR = floatArrayOf(
            -14f, 84f, 112f, 84f, 66f, 150f, 164f, 102f, 96f, 282f, 66f, 134f, 362f, 84f, 88f,
            462f, 66f, 158f, 544f, 102f, 104f, 660f, 84f, 138f, 760f, 66f, 92f, 842f, 102f, 124f,
            960f, 66f, 162f, 1042f, 84f, 100f, 1142f, 102f, 140f, 1260f, 66f, 106f, 1340f, 84f, 130f,
        )
    }
}

/** Arkadaki sabit gece: gökyüzü, yıldızlar ve iki sıra uzak bina. Ekran ve widget aynı çizimi kullanır. */
class SehirZemini {
    private val boya = Paint(Paint.ANTI_ALIAS_FLAG)
    private val arka = Path()
    private val on = Path()
    private var w = 0f
    private var h = 0f
    private var yogunluk = 1f

    fun hazirla(genislik: Float, yukseklik: Float, pxPerDp: Float) {
        w = genislik
        h = yukseklik
        yogunluk = pxPerDp
        val olcek = h * 0.42f / BOY
        uzakBinalar(arka, UZAK_ARKA, w, h, olcek, olcek)
        uzakBinalar(on, UZAK_ON, w, h, olcek, olcek)
    }

    /** Uygulamada binalar arkada değil sayfanın dibindedir (`SehirTabaniGorunumu`); widget hepsini buradan çizer. */
    fun ciz(canvas: Canvas, binalar: Boolean = true) {
        boya.color = SehirRenk.GOK
        canvas.drawRect(0f, 0f, w, h, boya)
        boya.color = SehirRenk.YILDIZ
        for (i in YILDIZ_X.indices) {
            canvas.drawCircle(w * YILDIZ_X[i], h * YILDIZ_Y[i], YILDIZ_R[i] * yogunluk, boya)
        }
        if (!binalar) return
        boya.color = Tema.SEHIR.dagArka
        canvas.drawPath(arka, boya)
        boya.color = Tema.SEHIR.dagOn
        canvas.drawPath(on, boya)
    }

    private companion object {
        const val BOY = 362f
        val YILDIZ_X = floatArrayOf(.05f, .17f, .30f, .41f, .55f, .66f, .78f, .93f, .11f, .48f, .86f, .24f, .60f, .97f)
        val YILDIZ_Y = floatArrayOf(.10f, .05f, .14f, .07f, .12f, .05f, .16f, .09f, .27f, .24f, .30f, .36f, .38f, .42f)
        val YILDIZ_R = floatArrayOf(1.6f, 1f, 1.3f, 1f, 1.6f, 1.2f, 1f, 1.5f, 1f, 1.3f, 1f, 1.5f, 1f, 1.2f)
    }
}

/** Haftalık şehirde bir günün binası: kaç penceresi var, kaçı yanıyor, hangi renk. */
data class SehirGunu(
    val harf: String,
    val pencere: Int,
    val yanan: Int,
    val renk: Int,
    val bugun: Boolean,
)

/**
 * Bugün ekranının üstündeki resim: son 7 gün, her gün bir bina. Bugünün binasında her pencere bir iştir,
 * iş bitince ışığı yanar. Ay, günün ne kadarının bittiğini gösterir. Sürekli canlandırma yoktur;
 * yeni bir pencere yanınca bir kez parlar.
 */
class HaftaSehriGorunumu(context: Context) : View(context) {
    private val d = resources.displayMetrics.density
    private val boya = Paint(Paint.ANTI_ALIAS_FLAG)
    private val yazi = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        textSize = 12f * resources.displayMetrics.scaledDensity
        typeface = resources.getFont(R.font.baloo2)
    }
    private val kutu = RectF()
    private val ayYolu = Path()
    private var gunler: List<SehirGunu> = emptyList()
    private var oran = 0f
    private var parlama = 1f
    private var canlandirma: ValueAnimator? = null

    fun ayarla(yeni: List<SehirGunu>, gunOrani: Float, parlasin: Boolean) {
        gunler = yeni
        oran = gunOrani.coerceIn(0f, 1f)
        ayiHazirla()
        canlandirma?.cancel()
        parlama = 1f
        if (parlasin && ValueAnimator.areAnimatorsEnabled()) {
            canlandirma = ValueAnimator.ofFloat(0f, 1f).apply {
                duration = 700
                addUpdateListener {
                    parlama = it.animatedValue as Float
                    invalidate()
                }
                start()
            }
        }
        invalidate()
    }

    override fun onDetachedFromWindow() {
        canlandirma?.cancel()
        super.onDetachedFromWindow()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        ayiHazirla()
    }

    private fun ayiHazirla() {
        val r = AY_YARICAP * d
        val cx = width - r - 6f * d
        val cy = r + 6f * d
        ayYolu.reset()
        if (oran <= 0f) return
        if (oran >= 1f) {
            ayYolu.addCircle(cx, cy, r, Path.Direction.CW)
            return
        }
        // Aydınlık taraf sağda: dış kenar yarım daire, iç kenar (gölge çizgisi) yarım elips.
        ayYolu.addArc(cx - r, cy - r, cx + r, cy + r, -90f, 180f)
        val e = max(r * abs(1f - 2f * oran), 0.5f)
        ayYolu.arcTo(cx - e, cy - r, cx + e, cy + r, 90f, if (oran < 0.5f) -180f else 180f, false)
        ayYolu.close()
    }

    override fun onDraw(canvas: Canvas) {
        val r = AY_YARICAP * d
        boya.color = SehirRenk.AY_KARANLIK
        canvas.drawCircle(width - r - 6f * d, r + 6f * d, r, boya)
        boya.color = SehirRenk.AY
        canvas.drawPath(ayYolu, boya)

        if (gunler.isEmpty()) return
        val harfAlani = 20f * d
        val zemin = height - harfAlani
        val ara = 6f * d
        val en = (width - ara * (gunler.size - 1)) / gunler.size
        for ((i, gun) in gunler.withIndex()) {
            val sol = i * (en + ara)
            val boy = zemin * (if (gun.bugun) BUGUN_BOYU else BOYLAR[i % BOYLAR.size])
            val ust = zemin - boy
            boya.color = SehirRenk.BINA
            kutu.set(sol, ust, sol + en, zemin + 6f * d)
            canvas.save()
            canvas.clipRect(0f, 0f, width.toFloat(), zemin)
            canvas.drawRoundRect(kutu, 5f * d, 5f * d, boya)
            canvas.restore()
            pencereleriCiz(canvas, gun, sol, ust, en, boy)
            yazi.color = if (gun.bugun) SehirRenk.ISIK else SehirRenk.SOLUK
            canvas.drawText(gun.harf, sol + en / 2f, height - 5f * d, yazi)
        }
    }

    private fun pencereleriCiz(canvas: Canvas, gun: SehirGunu, sol: Float, ust: Float, en: Float, boy: Float) {
        if (gun.pencere <= 0) return
        val sutun = if (gun.pencere > 10) 3 else 2
        val satir = (gun.pencere + sutun - 1) / sutun
        val kenar = 6f * d
        val bosluk = 4f * d
        val pEn = (en - 2 * kenar - bosluk * (sutun - 1)) / sutun
        val pBoy = min((boy - 2 * kenar - bosluk * (satir - 1)) / satir, pEn * 1.25f)
        if (pEn <= 0f || pBoy <= 0f) return
        for (k in 0 until gun.pencere) {
            val x = sol + kenar + (k % sutun) * (pEn + bosluk)
            // Işıklar alttan yukarı yanar.
            val y = ust + kenar + (satir - 1 - k / sutun) * (pBoy + bosluk)
            kutu.set(x, y, x + pEn, y + pBoy)
            boya.color = SehirRenk.SONUK
            canvas.drawRoundRect(kutu, 2f * d, 2f * d, boya)
            if (k < gun.yanan) {
                val son = gun.bugun && k == gun.yanan - 1
                boya.color = if (son) renkteAlfa(gun.renk, (255 * parlama).toInt()) else gun.renk
                canvas.drawRoundRect(kutu, 2f * d, 2f * d, boya)
            }
        }
    }

    private companion object {
        const val AY_YARICAP = 24f
        const val BUGUN_BOYU = 0.66f
        val BOYLAR = floatArrayOf(0.42f, 0.54f, 0.36f, 0.58f, 0.46f, 0.38f, 0.5f)
    }
}

/** Geçmiş ekranındaki bina: 5 hafta x 7 gün, her pencere bir gün. `null` henüz gelmemiş gündür. */
class GecmisBinasiGorunumu(context: Context) : View(context) {
    private val d = resources.displayMetrics.density
    private val boya = Paint(Paint.ANTI_ALIAS_FLAG)
    private val yazi = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        textSize = 12f * resources.displayMetrics.scaledDensity
        typeface = resources.getFont(R.font.baloo2)
        color = SehirRenk.SOLUK
    }
    private val kutu = RectF()
    private var izgara: List<String?> = emptyList()

    fun ayarla(yeni: List<String?>) {
        izgara = yeni
        invalidate()
    }

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val en = MeasureSpec.getSize(widthMeasureSpec)
        setMeasuredDimension(en, resolveSize((PENCERE_BOY * d * 5 + 4 * ARA * d + 24f * d).toInt(), heightMeasureSpec))
    }

    override fun onDraw(canvas: Canvas) {
        val ara = ARA * d
        val en = (width - 6 * ara) / 7f
        val boy = PENCERE_BOY * d
        for ((i, halka) in izgara.withIndex()) {
            val sol = (i % 7) * (en + ara)
            val ust = (i / 7) * (boy + ara)
            kutu.set(sol, ust, sol + en, ust + boy)
            if (halka == null) {
                boya.style = Paint.Style.STROKE
                boya.strokeWidth = d
                boya.color = SehirRenk.SONUK
                kutu.inset(d / 2f, d / 2f)
            } else {
                boya.style = Paint.Style.FILL
                boya.color = SehirRenk.halkaRengi(halka)
            }
            canvas.drawRoundRect(kutu, 5f * d, 5f * d, boya)
        }
        for (i in GUNLER.indices) {
            canvas.drawText(GUNLER[i], i * (en + ara) + en / 2f, height - 5f * d, yazi)
        }
    }

    private companion object {
        const val PENCERE_BOY = 30f
        const val ARA = 7f
        val GUNLER = arrayOf("Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pz")
    }
}
