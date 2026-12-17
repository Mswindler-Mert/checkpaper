package app.checkpaper.android

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.LayerDrawable
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import java.time.LocalDate
import java.util.Locale
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToLong

/** Unvan rozeti için yazı rengi ve 3 duraklı renk geçişi (Android bağımsız). */
data class UnvanStili(val yaziRengi: Int, val renk1: Int, val renk2: Int, val renk3: Int)

/** Hedef kartının ana rakam satırı: büyük değer + yanındaki küçük tamamlayıcı metin. */
data class KartRakam(val buyuk: String, val alt: String)

/**
 * Pano metin, oran ve rozet hesapları (saf Kotlin; Android sınıfı kullanmaz, JVM'de birim testlidir).
 * Masaüstü arkaplanı (`apps/wallpaper/src/gorunum.ts`) ile aynı kuralları paylaşır.
 */
object PanoMetni {
    private val AYLAR = arrayOf(
        "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
        "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
    )

    private val GUNLER = arrayOf(
        "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar",
    )

    /** Saate göre selamlama (`apps/wallpaper/src/gorunum.ts` ile aynı eşikler). */
    fun selam(saat: Int): String = when {
        saat < 5 -> "İyi geceler"
        saat < 12 -> "Günaydın"
        saat < 18 -> "İyi günler"
        else -> "İyi akşamlar"
    }

    /** `HH:mm` biçiminde saat (her zaman ASCII rakam). */
    fun saatMetni(saat: Int, dakika: Int): String =
        "%02d:%02d".format(Locale.US, saat.coerceIn(0, 23), dakika.coerceIn(0, 59))

    /** Örn. `17 Aralık Perşembe` (yerel ICU farklarından bağımsız Türkçe biçim). */
    fun tarihMetni(tarih: LocalDate): String {
        val ay = AYLAR[tarih.monthValue - 1]
        val gun = GUNLER[tarih.dayOfWeek.value - 1]
        return "${tarih.dayOfMonth} $ay $gun"
    }

    /** Odak kartının üst etiketi: `tamam` → BUGÜN, `yetismez` → DİKKAT, diğerleri → ŞİMDİ. */
    fun odakEtiketi(ton: String): String = when (ton) {
        "tamam" -> "BUGÜN"
        "yetismez" -> "DİKKAT"
        else -> "ŞİMDİ"
    }

    /**
     * Zincir kutusundaki halka doluluğu (`0..1`).
     * `en_az`: değer / tam eşik (veri yoksa 0).
     * `en_cok`: kalan hak oranı `1 - değer / tam eşik` (veri yoksa 1, aşımda 0).
     */
    fun halkaOrani(kart: WidgetKarti): Double {
        val v = kart.deger
        if (kart.yon == "en_az") {
            if (v == null) return 0.0
            if (kart.tamEsik <= 0.0) return 1.0
            return (v / kart.tamEsik).coerceIn(0.0, 1.0)
        }
        if (v == null) return 1.0
        if (kart.tamEsik <= 0.0) return if (v > 0.0) 0.0 else 1.0
        return (1.0 - v / kart.tamEsik).coerceIn(0.0, 1.0)
    }

    /** Hedef kartı ilerleme rayının doluluk oranı (`0..1`). */
    fun rayOrani(kart: WidgetKarti): Double {
        val v = kart.deger ?: 0.0
        if (kart.tamEsik <= 0.0) return if (v > 0.0) 1.0 else 0.0
        return (v / kart.tamEsik).coerceIn(0.0, 1.0)
    }

    /** Üst sınırlı (`en_cok`) hedefte limit aşıldı mı. */
    fun asimMi(kart: WidgetKarti): Boolean =
        kart.yon == "en_cok" && kart.deger != null && kart.deger > kart.tamEsik

    /** Beklenen tempo çizgisi yalnızca tamamlanmamış hedefte ve 0.02..1 aralığındayken çizilir. */
    fun isaretGosterilsinMi(kart: WidgetKarti, beklenenOran: Double?): Boolean =
        kart.sonuc != "tam" && beklenenOran != null && beklenenOran > 0.02 && beklenenOran < 1.0

    /**
     * Hedef kartındaki büyük rakam ve küçük açıklama:
     * - `en_az`: `7.340` + `/ 10.000 adım`
     * - `en_cok` (normal): `25 dk` + `kalan · 35 / 60 dk`
     * - `en_cok` (aşım): `+15 dk` + `aşım · 75 / 60 dk`
     */
    fun kartAnaRakam(kart: WidgetKarti): KartRakam {
        val birimEk = if (kart.birim.isEmpty() || kart.birim == "birim" || kart.birim == "tik") {
            ""
        } else {
            " ${kart.birim}"
        }
        if (kart.yon == "en_az") {
            return KartRakam(kart.degerMetni, "/ ${kart.limitMetni}$birimEk")
        }
        val deger = kart.deger ?: 0.0
        val asim = asimMi(kart)
        val buyuk = if (asim) {
            "+${Tempo.miktar(deger - kart.tamEsik, kart.birim)}"
        } else {
            Tempo.miktar(kart.tamEsik - deger, kart.birim)
        }
        val etiket = if (asim) "aşım" else "kalan"
        return KartRakam(buyuk, "$etiket · ${kart.degerMetni} / ${kart.limitMetni}$birimEk")
    }

    /** Tamamlanan hedef hapındaki üstü çizili metin (ör. `10.420 Adım`). */
    /** Haptaki değer: süre hedeflerinde okunur süre (`7 sa 30 dk`), diğerlerinde kartın değer metni. */
    fun hapDegeri(kart: WidgetKarti): String {
        val deger = kart.deger
        return if (kart.birim == "dk" && deger != null) Tempo.miktar(deger, "dk") else kart.degerMetni
    }

    fun tamamlananHapMetni(kart: WidgetKarti): String = "${hapDegeri(kart)} ${kart.baslik}"

    /** Alt bilgi satırındaki son güncelleme metni (ör. `Son güncelleme 5 dk önce`). */
    fun gecenSureMetni(hesapMs: Long, simdiMs: Long): String {
        val farkMs = max(0L, simdiMs - hesapMs)
        val dk = (farkMs / 60_000.0).roundToLong()
        return when {
            dk < 1L -> "Son güncelleme az önce"
            dk < 60L -> "Son güncelleme $dk dk önce"
            else -> "Son güncelleme ${dk / 60L} sa önce"
        }
    }

    /** Beş zincir unvanı için masaüstü arkaplanıyla aynı rozet renk geçişleri. */
    fun unvanStili(unvan: String): UnvanStili = when (unvan) {
        "Başlangıç" -> UnvanStili(0xFFE5E7EB.toInt(), 0x24FFFFFF, 0x1AFFFFFF, 0x24FFFFFF)
        "Haftalık Zincir" -> UnvanStili(0xFF111827.toInt(), 0xFFFCD9B6.toInt(), 0xFFC08457.toInt(), 0xFFF5CBA7.toInt())
        "Altın Zincir" -> UnvanStili(0xFF111827.toInt(), 0xFFFDE68A.toInt(), 0xFFF59E0B.toInt(), 0xFFFEF3C7.toInt())
        "Efsane Zincir" -> UnvanStili(0xFFFFFFFF.toInt(), 0xFFA855F7.toInt(), 0xFFEC4899.toInt(), 0xFFF59E0B.toInt())
        else -> UnvanStili(0xFF111827.toInt(), 0xFFE5E7EB.toInt(), 0xFF9CA3AF.toInt(), 0xFFF3F4F6.toInt())
    }
}

// ------------------------------------------------------------------ Renk ve cam yardımcıları

internal fun renkteAlfa(renk: Int, alfa: Int): Int =
    (renk and 0x00FFFFFF) or ((alfa and 0xFF) shl 24)

internal fun koyulastir(renk: Int, oran: Float): Int {
    val r = (Color.red(renk) * oran).toInt().coerceIn(0, 255)
    val g = (Color.green(renk) * oran).toInt().coerceIn(0, 255)
    val b = (Color.blue(renk) * oran).toInt().coerceIn(0, 255)
    return Color.argb(Color.alpha(renk), r, g, b)
}

/** Yarı saydam koyu cam kutu arka planı (masaüstü `.cam` stiline yakın). */
internal fun camArkaPlan(density: Float, koseDp: Float = 20f): Drawable {
    val kose = koseDp * density
    val taban = GradientDrawable().apply {
        cornerRadius = kose
        setColor(0x5A080914)
    }
    val parilti = GradientDrawable(
        GradientDrawable.Orientation.TL_BR,
        intArrayOf(Tema.CAM, 0x07FFFFFF),
    ).apply {
        cornerRadius = kose
        setStroke(max(1, density.toInt()), 0x22FFFFFF)
    }
    return LayerDrawable(arrayOf(taban, parilti))
}

// ------------------------------------------------------------------ Özel görünümler

/**
 * Tam ekran statik sahne arka planı: temanın doğrusal zemin geçişi, üç radyal ışık lekesi,
 * sabit yıldız noktaları ve altta iki katmanlı dağ silüeti.
 * Tüm `Paint`, `Shader` ve `Path` nesneleri `onSizeChanged` içinde hazırlanır (`onDraw` ayırma yapmaz).
 */
class SahneArkaplanGorunumu(context: Context) : View(context) {
    private var tema: Tema = Tema.VARSAYILAN
    private val yogunluk = resources.displayMetrics.density

    private val zeminBoya = Paint(Paint.ANTI_ALIAS_FLAG)
    private val isik1Boya = Paint(Paint.ANTI_ALIAS_FLAG)
    private val isik2Boya = Paint(Paint.ANTI_ALIAS_FLAG)
    private val isik3Boya = Paint(Paint.ANTI_ALIAS_FLAG)
    private val yildizBoya = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val dagArkaBoya = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val dagOnBoya = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }

    private val dagArkaYolu = Path()
    private val dagOnYolu = Path()

    private val yildizX = FloatArray(YILDIZ_X.size)
    private val yildizY = FloatArray(YILDIZ_X.size)
    private val yildizR = FloatArray(YILDIZ_X.size)
    private val yildizRenkler = IntArray(YILDIZ_X.size)

    fun temaAyarla(yeni: Tema) {
        if (tema == yeni && zeminBoya.shader != null) return
        tema = yeni
        if (width > 0 && height > 0) {
            katmanlariHazirla(width, height)
        }
        invalidate()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        if (w > 0 && h > 0) {
            katmanlariHazirla(w, h)
        }
    }

    private fun katmanlariHazirla(w: Int, h: Int) {
        val wf = w.toFloat()
        val hf = h.toFloat()

        // 160° civarı koyu zemin geçişi (zemin1 → zemin2 → zemin3)
        zeminBoya.shader = LinearGradient(
            wf * 0.15f, 0f, wf * 0.85f, hf,
            intArrayOf(tema.zemin1, tema.zemin2, tema.zemin3),
            floatArrayOf(0f, 0.45f, 1f),
            Shader.TileMode.CLAMP,
        )

        // Üç radyal ışık lekesi (aynı rengin saydamına söner; gri bantlaşma oluşmaz)
        val r1 = max(wf * 0.72f, 1f)
        isik1Boya.shader = RadialGradient(
            wf * 0.14f, hf * 0.14f, r1,
            intArrayOf(tema.isik1, renkteAlfa(tema.isik1, 0)),
            floatArrayOf(0f, 1f),
            Shader.TileMode.CLAMP,
        )
        val r2 = max(wf * 0.68f, 1f)
        isik2Boya.shader = RadialGradient(
            wf * 0.25f, hf * 0.84f, r2,
            intArrayOf(tema.isik2, renkteAlfa(tema.isik2, 0)),
            floatArrayOf(0f, 1f),
            Shader.TileMode.CLAMP,
        )
        val r3 = max(wf * 0.74f, 1f)
        isik3Boya.shader = RadialGradient(
            wf * 0.88f, hf * 0.34f, r3,
            intArrayOf(tema.isik3, renkteAlfa(tema.isik3, 0)),
            floatArrayOf(0f, 1f),
            Shader.TileMode.CLAMP,
        )

        // Yıldız koordinatları ve temaya göre saydamlıkları
        val yildizSaydamlik = when (tema) {
            Tema.GECE -> 0.58f
            Tema.GUN_BATIMI -> 0.20f
            Tema.KUZEY -> 0.72f
            Tema.OKYANUS -> 0.34f
        }
        val alfa = (255f * yildizSaydamlik).toInt().coerceIn(0, 255)
        for (i in YILDIZ_X.indices) {
            yildizX[i] = wf * YILDIZ_X[i]
            yildizY[i] = hf * YILDIZ_Y[i]
            yildizR[i] = YILDIZ_R_DP[i] * yogunluk
            yildizRenkler[i] = renkteAlfa(YILDIZ_RENK[i], alfa)
        }

        // Altta iki sıra dağ silüeti (ekranın alt ~%22'si)
        val dagYukseklik = hf * 0.22f
        val dagUst = hf - dagYukseklik
        dagArkaBoya.color = renkteAlfa(tema.dagArka, 0xBF)
        dagArkaYolu.reset()
        dagArkaYolu.moveTo(0f, hf)
        for (i in DAG_ARKA_X.indices) {
            dagArkaYolu.lineTo(wf * DAG_ARKA_X[i], dagUst + dagYukseklik * DAG_ARKA_Y[i])
        }
        dagArkaYolu.lineTo(wf, hf)
        dagArkaYolu.close()

        dagOnBoya.shader = LinearGradient(
            0f, dagUst + dagYukseklik * 0.45f, 0f, hf,
            koyulastir(tema.dagArka, 0.85f), tema.dagOn,
            Shader.TileMode.CLAMP,
        )
        dagOnYolu.reset()
        dagOnYolu.moveTo(0f, hf)
        for (i in DAG_ON_X.indices) {
            dagOnYolu.lineTo(wf * DAG_ON_X[i], dagUst + dagYukseklik * DAG_ON_Y[i])
        }
        dagOnYolu.lineTo(wf, hf)
        dagOnYolu.close()
    }

    override fun onDraw(canvas: Canvas) {
        val wf = width.toFloat()
        val hf = height.toFloat()
        if (wf <= 0f || hf <= 0f) return

        canvas.drawRect(0f, 0f, wf, hf, zeminBoya)
        canvas.drawRect(0f, 0f, wf, hf, isik1Boya)
        canvas.drawRect(0f, 0f, wf, hf, isik2Boya)
        canvas.drawRect(0f, 0f, wf, hf, isik3Boya)

        for (i in YILDIZ_X.indices) {
            yildizBoya.color = yildizRenkler[i]
            canvas.drawCircle(yildizX[i], yildizY[i], yildizR[i], yildizBoya)
        }

        canvas.drawPath(dagArkaYolu, dagArkaBoya)
        canvas.drawPath(dagOnYolu, dagOnBoya)
    }

    private companion object {
        val YILDIZ_X = floatArrayOf(0.18f, 0.72f, 0.44f, 0.86f, 0.11f, 0.58f, 0.30f, 0.92f, 0.06f, 0.51f, 0.79f, 0.23f)
        val YILDIZ_Y = floatArrayOf(0.12f, 0.08f, 0.24f, 0.42f, 0.52f, 0.17f, 0.06f, 0.28f, 0.34f, 0.36f, 0.58f, 0.66f)
        val YILDIZ_R_DP = floatArrayOf(1.1f, 1.0f, 1.5f, 1.0f, 1.1f, 1.0f, 1.3f, 1.1f, 1.0f, 1.2f, 1.0f, 1.2f)
        val YILDIZ_RENK = intArrayOf(
            0xFFFFFFFF.toInt(), 0xFFFFFFFF.toInt(), 0xFFC7D2FE.toInt(), 0xFFFFFFFF.toInt(),
            0xFFFBCFE8.toInt(), 0xFFFFFFFF.toInt(), 0xFFFFFFFF.toInt(), 0xFFA5F3FC.toInt(),
            0xFFFFFFFF.toInt(), 0xFFFFFFFF.toInt(), 0xFFC7D2FE.toInt(), 0xFFFFFFFF.toInt(),
        )

        val DAG_ARKA_X = floatArrayOf(0f, 0.14f, 0.27f, 0.43f, 0.58f, 0.72f, 0.86f, 1f)
        val DAG_ARKA_Y = floatArrayOf(0.55f, 0.28f, 0.48f, 0.16f, 0.46f, 0.22f, 0.42f, 0.30f)

        val DAG_ON_X = floatArrayOf(0f, 0.18f, 0.35f, 0.52f, 0.69f, 0.85f, 1f)
        val DAG_ON_Y = floatArrayOf(0.72f, 0.48f, 0.68f, 0.42f, 0.66f, 0.50f, 0.62f)
    }
}

/** Zincir kutusundaki tek bir günlük hedef halkası. */
data class HalkaVerisi(val renk: Int, val oran: Float)

/**
 * İç içe hedef halkaları (en çok 6 halka). Merkezdeki zincir sayısı ve "GÜN" metni
 * dışarıdaki `FrameLayout` içinde bunun üzerine ortalanır. `onDraw` nesne ayırmaz.
 */
class ZincirHalkalariGorunumu(context: Context) : View(context) {
    private val yogunluk = resources.displayMetrics.density
    private var halkalar: List<HalkaVerisi> = emptyList()

    private val zeminBoya = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val parlamaBoya = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }
    private val dolguBoya = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }

    private val kutular = Array(EN_COK_HALKA) { RectF() }
    private val bosKutu = RectF()

    fun halkalariAyarla(liste: List<HalkaVerisi>) {
        halkalar = liste.take(EN_COK_HALKA)
        if (width > 0 && height > 0) {
            geometriyiHazirla(width, height)
        }
        invalidate()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        if (w > 0 && h > 0) {
            geometriyiHazirla(w, h)
        }
    }

    private fun geometriyiHazirla(w: Int, h: Int) {
        val cx = w * 0.5f
        val cy = h * 0.5f
        val minKenar = min(w, h).toFloat()
        val sayi = halkalar.size

        // Halka sayısı arttıkça kalınlık ve adım hafifçe daralır; ortadaki zincir yazısına yer kalır.
        val kalinlikDp = when {
            sayi >= 6 -> 6.5f
            sayi == 5 -> 7.5f
            else -> 8.5f
        }
        val adimDp = when {
            sayi >= 6 -> 10.0f
            sayi == 5 -> 11.5f
            else -> 13.0f
        }
        val kalinlik = kalinlikDp * yogunluk
        val adim = adimDp * yogunluk

        zeminBoya.strokeWidth = kalinlik
        dolguBoya.strokeWidth = kalinlik
        parlamaBoya.strokeWidth = kalinlik + 5f * yogunluk

        val disYaricap = minKenar * 0.5f - parlamaBoya.strokeWidth * 0.5f - 2f * yogunluk
        val guvenliDis = max(disYaricap, 4f * yogunluk)
        bosKutu.set(cx - guvenliDis, cy - guvenliDis, cx + guvenliDis, cy + guvenliDis)

        for (i in 0 until EN_COK_HALKA) {
            val r = max(guvenliDis - i * adim, 4f * yogunluk)
            kutular[i].set(cx - r, cy - r, cx + r, cy + r)
        }
    }

    override fun onDraw(canvas: Canvas) {
        if (width <= 0 || height <= 0) return
        if (halkalar.isEmpty()) {
            zeminBoya.color = Tema.CAM_KENAR
            canvas.drawOval(bosKutu, zeminBoya)
            return
        }
        for (i in halkalar.indices) {
            val halka = halkalar[i]
            val kutu = kutular[i]
            zeminBoya.color = renkteAlfa(halka.renk, 0x24)
            canvas.drawOval(kutu, zeminBoya)

            val oran = halka.oran.coerceIn(0f, 1f)
            if (oran > 0f) {
                val aci = max(1f, 360f * oran)
                parlamaBoya.color = renkteAlfa(halka.renk, 0x33)
                canvas.drawArc(kutu, -90f, aci, false, parlamaBoya)
                dolguBoya.color = halka.renk
                canvas.drawArc(kutu, -90f, aci, false, dolguBoya)
            }
        }
    }

    private companion object {
        const val EN_COK_HALKA = 6
    }
}

/**
 * Hedef kartının parlayan ilerleme rayı ve isteğe bağlı "şu an burada olmalıydın" işareti.
 * `onDraw` içinde nesne ayırmaz; gradyan ve dikdörtgenler `onSizeChanged` / `ayarla`da kurulur.
 */
class IlerlemeRayiGorunumu(context: Context) : View(context) {
    private val yogunluk = resources.displayMetrics.density
    private var oran = 0f
    private var renk = Tema.YESIL
    private var asim = false
    private var beklenenOran: Float? = null

    private val zeminBoya = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
        color = 0x16FFFFFF
    }
    private val parlamaBoya = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val dolguBoya = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val isaretBoya = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
        color = 0xCCFFFFFF.toInt()
    }

    private val rayKutu = RectF()
    private val parlamaKutu = RectF()
    private val dolguKutu = RectF()
    private val isaretKutu = RectF()
    private var rayYaricap = 0f
    private var isaretYaricap = 0f

    fun ayarla(oran: Float, renk: Int, asim: Boolean, beklenenOran: Float?) {
        this.oran = oran.coerceIn(0f, 1f)
        this.renk = renk
        this.asim = asim
        this.beklenenOran = beklenenOran
        if (width > 0 && height > 0) {
            geometriyiHazirla(width, height)
        }
        invalidate()
    }

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val istenenYukseklik = (16f * yogunluk).toInt()
        val w = resolveSize(suggestedMinimumWidth, widthMeasureSpec)
        val h = resolveSize(istenenYukseklik, heightMeasureSpec)
        setMeasuredDimension(w, h)
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        if (w > 0 && h > 0) {
            geometriyiHazirla(w, h)
        }
    }

    private fun geometriyiHazirla(w: Int, h: Int) {
        val wf = w.toFloat()
        val hf = h.toFloat()
        val rayYukseklik = 7f * yogunluk
        val ust = (hf - rayYukseklik) * 0.5f
        val alt = ust + rayYukseklik
        rayYaricap = rayYukseklik * 0.5f

        rayKutu.set(0f, ust, wf, alt)

        val dolguGenislik = if (oran > 0f) max(rayYukseklik, wf * oran).coerceAtMost(wf) else 0f
        dolguKutu.set(0f, ust, dolguGenislik, alt)

        val parlamaPay = 2.5f * yogunluk
        parlamaKutu.set(
            0f,
            max(0f, ust - parlamaPay),
            dolguGenislik,
            min(hf, alt + parlamaPay),
        )

        val basRenk = if (asim) 0xFFB91C1C.toInt() else koyulastir(renk, 0.7f)
        val sonRenk = if (asim) Tema.KIRMIZI else renk
        parlamaBoya.color = renkteAlfa(sonRenk, 0x3D)
        dolguBoya.shader = LinearGradient(
            0f, ust, max(dolguGenislik, 1f), ust,
            basRenk, sonRenk,
            Shader.TileMode.CLAMP,
        )

        val beklenen = beklenenOran
        if (beklenen != null && beklenen > 0.02f && beklenen < 1f) {
            val isaretGen = 2f * yogunluk
            isaretYaricap = isaretGen * 0.5f
            val x = (wf * beklenen).coerceIn(isaretGen, wf - isaretGen)
            val kenarPay = 1.5f * yogunluk
            isaretKutu.set(x - isaretGen * 0.5f, kenarPay, x + isaretGen * 0.5f, hf - kenarPay)
        } else {
            isaretKutu.setEmpty()
        }
    }

    override fun onDraw(canvas: Canvas) {
        if (width <= 0 || height <= 0) return
        canvas.drawRoundRect(rayKutu, rayYaricap, rayYaricap, zeminBoya)
        if (oran > 0f) {
            canvas.drawRoundRect(parlamaKutu, rayYaricap, rayYaricap, parlamaBoya)
            canvas.drawRoundRect(dolguKutu, rayYaricap, rayYaricap, dolguBoya)
        }
        if (isaretKutu.width() > 0f) {
            canvas.drawRoundRect(isaretKutu, isaretYaricap, isaretYaricap, isaretBoya)
        }
    }
}

/**
 * Üstü beyaz, altı temanın `saatAlt` rengine geçen büyük saat yazısı.
 * Gradyan yalnızca boyut ya da tema değişince hazırlanır.
 */
class SaatMetniGorunumu(context: Context) : TextView(context) {
    private var altRenk = Tema.VARSAYILAN.saatAlt

    init {
        setTextColor(Color.WHITE)
    }

    fun altRenkAyarla(renk: Int) {
        if (altRenk == renk && paint.shader != null) return
        altRenk = renk
        if (height > 0) {
            gradyanHazirla(height)
        }
        invalidate()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        if (h > 0) {
            gradyanHazirla(h)
        }
    }

    private fun gradyanHazirla(h: Int) {
        paint.shader = LinearGradient(
            0f, h * 0.25f, 0f, h.toFloat(),
            Color.WHITE, altRenk,
            Shader.TileMode.CLAMP,
        )
    }
}

/**
 * Tamamlanan hedef haplarını satırlara sığdıkça saran hafif akış yerleşimi
 * (ek bağımlılık olmadan FlexboxLayout davranışı).
 */
class AkisYerlesimi(context: Context) : ViewGroup(context) {
    private val yogunluk = resources.displayMetrics.density
    var yatayBosluk: Int = (8 * yogunluk).toInt()
    var dikeyBosluk: Int = (8 * yogunluk).toInt()

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val maxGenislik = if (MeasureSpec.getMode(widthMeasureSpec) == MeasureSpec.UNSPECIFIED) {
            Int.MAX_VALUE
        } else {
            max(0, MeasureSpec.getSize(widthMeasureSpec) - paddingLeft - paddingRight)
        }
        val cocukGenSpec = MeasureSpec.makeMeasureSpec(maxGenislik, MeasureSpec.AT_MOST)
        val cocukYukSpec = MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED)

        var satirX = 0
        var satirY = 0
        var satirYuk = 0
        var enGenis = 0

        for (i in 0 until childCount) {
            val cocuk = getChildAt(i)
            if (cocuk.visibility == GONE) continue
            cocuk.measure(cocukGenSpec, cocukYukSpec)
            val cw = cocuk.measuredWidth
            val ch = cocuk.measuredHeight

            if (satirX > 0 && satirX + cw > maxGenislik) {
                satirY += satirYuk + dikeyBosluk
                satirX = 0
                satirYuk = 0
            }
            enGenis = max(enGenis, satirX + cw)
            satirX += cw + yatayBosluk
            satirYuk = max(satirYuk, ch)
        }

        val toplamGen = paddingLeft + paddingRight + enGenis
        val toplamYuk = paddingTop + paddingBottom + satirY + satirYuk
        setMeasuredDimension(
            resolveSize(toplamGen, widthMeasureSpec),
            resolveSize(toplamYuk, heightMeasureSpec),
        )
    }

    override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
        val maxGenislik = max(0, r - l - paddingLeft - paddingRight)
        var satirX = 0
        var satirY = 0
        var satirYuk = 0

        for (i in 0 until childCount) {
            val cocuk = getChildAt(i)
            if (cocuk.visibility == GONE) continue
            val cw = cocuk.measuredWidth
            val ch = cocuk.measuredHeight

            if (satirX > 0 && satirX + cw > maxGenislik) {
                satirY += satirYuk + dikeyBosluk
                satirX = 0
                satirYuk = 0
            }
            val sol = paddingLeft + satirX
            val ust = paddingTop + satirY
            cocuk.layout(sol, ust, sol + cw, ust + ch)
            satirX += cw + yatayBosluk
            satirYuk = max(satirYuk, ch)
        }
    }
}
