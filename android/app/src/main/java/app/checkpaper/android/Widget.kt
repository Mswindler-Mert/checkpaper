package app.checkpaper.android

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import androidx.work.OneTimeWorkRequest
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.io.IOException
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import kotlin.math.min
import kotlin.math.sqrt
import org.json.JSONException
import org.json.JSONObject

/** Widget'ın dik ve yatay ekrandaki (genişlik, yükseklik) ölçüsü, dp. */
data class WidgetOlculeri(val dik: Pair<Int, Int>, val yatay: Pair<Int, Int>)

/** Widget metinleri, boyut seçimi ve renk kuralları (Android bağımsız, birim testli). */
object WidgetMetni {
    /** Büyük 4×2 widget'ta sağ sütuna kırpılmadan sığan en çok hedef satırı sayısı. */
    const val EN_COK_SATIR = 4

    /** Bu genişliğin (dp) altında küçük 2×2 yerleşim kullanılır. */
    const val KUCUK_ESIK_DP = 180

    private const val EN_COK_ARKAPLAN_KENAR = 420f
    private const val EN_COK_ARKAPLAN_ALAN = 90_000f

    /** `minWidthDp <= 0` ise boyut henüz bildirilmemiştir: varsayılan büyük yerleşim. */
    fun kucukMu(minWidthDp: Int): Boolean = minWidthDp in 1 until KUCUK_ESIK_DP

    /**
     * Android'in bildirdiği alt/üst sınırları gerçek ölçülere çevirir: dik ekranda widget
     * `en az genişlik × en çok yükseklik`, yatay ekranda `en çok genişlik × en az yükseklik` kaplar.
     * Üst sınır bildirilmemişse (0) alt sınır kullanılır.
     */
    fun ekranOlculeri(
        enAzGenislik: Int,
        enCokGenislik: Int,
        enAzYukseklik: Int,
        enCokYukseklik: Int,
    ): WidgetOlculeri = WidgetOlculeri(
        dik = enAzGenislik to maxOf(enAzYukseklik, enCokYukseklik),
        yatay = maxOf(enAzGenislik, enCokGenislik) to enAzYukseklik,
    )

    /**
     * Arka plan bitmap boyutu (px): widget en-boy oranını korur; RemoteViews bellek sınırını
     * aşmamak için en uzun kenar ve toplam piksel sayısı sınırlanır.
     */
    fun arkaplanOlcusu(genislikDp: Int, yukseklikDp: Int, kucuk: Boolean, yogunluk: Float): Pair<Int, Int> {
        val wDp = if (genislikDp > 0) genislikDp else if (kucuk) 130 else 280
        val hDp = if (yukseklikDp > 0) yukseklikDp else 130
        val yog = yogunluk.coerceIn(1f, 2f)
        var w = wDp * yog
        var h = hDp * yog
        val enBuyukKenar = maxOf(w, h)
        if (enBuyukKenar > EN_COK_ARKAPLAN_KENAR) {
            val s = EN_COK_ARKAPLAN_KENAR / enBuyukKenar
            w *= s
            h *= s
        }
        val alan = w * h
        if (alan > EN_COK_ARKAPLAN_ALAN) {
            val s = sqrt(EN_COK_ARKAPLAN_ALAN / alan)
            w *= s
            h *= s
        }
        return w.toInt().coerceAtLeast(64) to h.toInt().coerceAtLeast(64)
    }

    /** Hedef sayısı yuvaları aşarsa son yuva `+N hedef daha` notuna ayrılır: (gösterilen satır, gizlenen). */
    fun satirPlani(toplam: Int): Pair<Int, Int> =
        if (toplam <= EN_COK_SATIR) toplam to 0 else (EN_COK_SATIR - 1) to (toplam - (EN_COK_SATIR - 1))

    fun fazlaMetni(gizlenen: Int): String = "+$gizlenen hedef daha"

    fun gorevBaslikMetni(gorevOzeti: GorevOzeti): String =
        "Görevler ${gorevOzeti.biten}/${gorevOzeti.toplam}"

    fun gorevSatirMetni(satir: GorevSatiri): String = "• ${satir.baslik}"

    fun gorevSatirRengi(satir: GorevSatiri): Int = if (satir.geciken) Tema.TURUNCU else Tema.YAZI

    fun gorevFazlaMetni(gizlenen: Int): String = "+$gizlenen daha"

    /** `tam`, `bronz`, `devam`, `asim`: hedef yönü ve sonucuna göre çubuk durumu. */
    fun cubukTuru(kart: WidgetKarti): String {
        if (kart.yon == "en_cok") {
            return when (kart.sonuc) {
                // Verisi girilmemiş en_cok hedefinde core sonuc="yok" döndürür; aşım sayılmaz.
                "yok" -> if (kart.deger != null) "asim" else "devam"
                "bronz" -> "bronz"
                else -> if (kart.oran >= 80) "bronz" else "devam"
            }
        }
        return when (kart.sonuc) {
            "tam" -> "tam"
            "bronz" -> "bronz"
            else -> "devam"
        }
    }

    /** İlerleme çubuğu rengi: aşım kırmızı, bronz/uyarı bronz, diğerleri hedefin kendi rengi. */
    fun cubukRengi(kart: WidgetKarti, sira: Int, tema: Tema): Int = when (cubukTuru(kart)) {
        "asim" -> Tema.KIRMIZI
        "bronz" -> Tema.BRONZ
        else -> tema.hedefRengi(sira)
    }

    /**
     * Hedef halkasının doluluğu (`0..1`, masaüstü `gorunum.ts` `halkaOrani` ile aynı).
     * `en_az`: değer / tam eşik; `en_cok`: kalan hak (`1 - değer / tam eşik`).
     */
    fun halkaOrani(kart: WidgetKarti): Float {
        val v = kart.deger
        if (kart.yon == "en_az") {
            if (v == null) return 0f
            if (kart.tamEsik <= 0.0) return 1f
            return (v / kart.tamEsik).toFloat().coerceIn(0f, 1f)
        }
        if (v == null) return 1f
        if (kart.tamEsik <= 0.0) return if (v > 0.0) 0f else 1f
        return (1.0 - v / kart.tamEsik).toFloat().coerceIn(0f, 1f)
    }

    fun zincirMetni(ozet: WidgetOzeti): String = "🔥 ${ozet.zincir} gün"

    /** Büyük widget üst başlığı: zincir gün sayısı ve kalkan hakkı. */
    fun baslikMetni(ozet: WidgetOzeti): String = "🔥 ${ozet.zincir} gün · 🛡 ${ozet.hak}/2"

    fun altMetni(ozet: WidgetOzeti): String {
        val parcalar = ArrayList<String>()
        parcalar.add(ozet.unvan)
        if (ozet.hak > 0) parcalar.add("🛡 ${ozet.hak}")
        if (ozet.kalkanKullanildi) parcalar.add("kalkan kullanıldı")
        return parcalar.joinToString(" · ")
    }

    fun satirBasligi(kart: WidgetKarti): String =
        if (kart.yon == "en_az" && kart.sonuc == "tam") "✓ ${kart.baslik}" else kart.baslik

    fun satirDegeri(kart: WidgetKarti): String {
        val birim = if (kart.birim == "birim" || kart.birim == "tik") "" else " ${kart.birim}"
        val ek = if (kart.yon == "en_cok") "en çok " else ""
        return "${kart.degerMetni} / $ek${kart.limitMetni}$birim"
    }

    /** Başlıktaki küçük güncelleme saati metni; ör. `Son: 14:32`. */
    fun guncellemeMetni(hesapMs: Long, zone: ZoneId): String =
        "Son: " + DateTimeFormatter.ofPattern("HH:mm").format(Instant.ofEpochMilli(hesapMs).atZone(zone))

    /**
     * Hedef satırları varken başlıktaki küçük not: hata/yenileme durumu varsa kısa hali, yoksa güncelleme saati.
     * Böylece alt satır kalmaz ve içerik alttan kesilmez.
     */
    fun ustNot(durum: String?, hesapMs: Long, zone: ZoneId): String {
        if (durum == null) return guncellemeMetni(hesapMs, zone)
        if (durum.startsWith("Güncelleniyor")) return durum
        return "⚠ " + durum.substringAfter(": ")
    }
}

/** Widget için çıkan durum: hesaplanan özet ya da kısa bir not. */
interface WidgetDeposu {
    var widgetOzeti: String?
    var widgetDurumu: String?
}

/**
 * `arkaplan` ucundan ham veriyi çekip widget özetini hesaplar ve önbelleğe yazar. Hiçbir koşulda istisna
 * fırlatmaz; başarısızlıkta son iyi özet korunur, yalnızca durum notu değişir. `true` = özet yenilendi.
 */
class WidgetEsitleyici(private val kaynak: HedefKaynagi, private val depo: WidgetDeposu) {
    fun calistir(cihazAdresi: String, anahtar: String, simdiMs: Long): Boolean {
        val yanit = try {
            kaynak.cek(Eslestirme.arkaplanAdresi(cihazAdresi), anahtar)
        } catch (e: IOException) {
            depo.widgetDurumu = "Güncellenemedi: ağ hatası"
            return false
        }
        if (yanit.kod !in 200..299) {
            depo.widgetDurumu = "Güncellenemedi: " + Payload.hataOzeti(yanit.kod, yanit.govde)
            return false
        }
        val ozet = try {
            val veri = JSONObject(yanit.govde).optJSONObject("veri")
            if (veri == null) {
                depo.widgetDurumu = "Güncellenemedi: beklenmeyen yanıt"
                return false
            }
            OzetHesabi.hesapla(veri, simdiMs)
        } catch (e: JSONException) {
            depo.widgetDurumu = "Güncellenemedi: beklenmeyen yanıt"
            return false
        } catch (e: RuntimeException) {
            depo.widgetDurumu = "Hesaplanamadı: ${e.javaClass.simpleName}"
            return false
        }
        depo.widgetOzeti = ozet.jsonMetni()
        depo.widgetDurumu = null
        return true
    }
}

/** Ana ekran widget'ı: önbellekteki özeti çizer, yenile düğmesi ve uygulamayı açan dokunuş ekler. */
class CheckpaperWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        WidgetGoruntusu.ciz(context, appWidgetManager, appWidgetIds)
        // Yeni yerleştirilen / yeniden başlayan widget eski veriyle kalmasın.
        if (Depo(context).eslesmisMi()) WidgetYenileyici.hemen(context)
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle,
    ) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions)
        WidgetGoruntusu.cizTek(context, appWidgetManager, appWidgetId, newOptions)
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == ACTION_YENILE) {
            val depo = Depo(context)
            if (depo.eslesmisMi()) {
                depo.widgetDurumu = "Güncelleniyor…"
                WidgetGoruntusu.hepsiniCiz(context)
                WidgetYenileyici.hemen(context)
            } else {
                WidgetGoruntusu.hepsiniCiz(context)
            }
            return
        }
        super.onReceive(context, intent)
    }

    companion object {
        const val ACTION_YENILE = "app.checkpaper.android.WIDGET_YENILE"
    }
}

object WidgetGoruntusu {
    private val SATIRLAR = intArrayOf(
        R.id.w_satir0, R.id.w_satir1, R.id.w_satir2, R.id.w_satir3,
    )
    private val NOKTALAR = intArrayOf(
        R.id.w_nokta0, R.id.w_nokta1, R.id.w_nokta2, R.id.w_nokta3,
    )
    private val BASLIKLAR = intArrayOf(
        R.id.w_baslik0, R.id.w_baslik1, R.id.w_baslik2, R.id.w_baslik3,
    )
    private val DEGERLER = intArrayOf(
        R.id.w_deger0, R.id.w_deger1, R.id.w_deger2, R.id.w_deger3,
    )
    private val CUBUKLAR = intArrayOf(
        R.id.w_bar0, R.id.w_bar1, R.id.w_bar2, R.id.w_bar3,
    )
    private val GOREV_SATIRLARI = intArrayOf(
        R.id.w_gorev0, R.id.w_gorev1, R.id.w_gorev2,
    )

    private const val EN_COK_HALKA = 6
    private const val KOSE_YARICAPI_DP = 22f
    private const val HALKA_BUYUK_PX = 196
    private const val CUBUK_GENISLIK_PX = 180
    private const val CUBUK_YUKSEKLIK_PX = 10
    private const val NOKTA_PX = 18

    fun hepsiniCiz(context: Context) {
        val yonetici = AppWidgetManager.getInstance(context)
        val idler = yonetici.getAppWidgetIds(ComponentName(context, CheckpaperWidget::class.java))
        if (idler.isNotEmpty()) ciz(context, yonetici, idler)
    }

    fun varMi(context: Context): Boolean =
        AppWidgetManager.getInstance(context)
            .getAppWidgetIds(ComponentName(context, CheckpaperWidget::class.java)).isNotEmpty()

    fun ciz(context: Context, yonetici: AppWidgetManager, idler: IntArray) {
        val depo = Depo(context)
        for (id in idler) {
            val secenek = yonetici.getAppWidgetOptions(id)
            yonetici.updateAppWidget(id, olustur(context, depo, secenek))
        }
    }

    fun cizTek(context: Context, yonetici: AppWidgetManager, id: Int, secenek: Bundle) {
        val depo = Depo(context)
        yonetici.updateAppWidget(id, olustur(context, depo, secenek))
    }

    private fun olustur(context: Context, depo: Depo, secenek: Bundle?): RemoteViews {
        val olculer = WidgetMetni.ekranOlculeri(
            enAzGenislik = secenek?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0) ?: 0,
            enCokGenislik = secenek?.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 0) ?: 0,
            enAzYukseklik = secenek?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0) ?: 0,
            enCokYukseklik = secenek?.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0) ?: 0,
        )
        // Küçük/büyük seçimi iki yönde de aynı kalır; ekran dönünce yerleşim değişmez.
        val kucuk = WidgetMetni.kucukMu(olculer.dik.first)
        val dik = tekYonOlustur(context, depo, olculer.dik, kucuk)
        if (olculer.dik == olculer.yatay) return dik
        return RemoteViews(tekYonOlustur(context, depo, olculer.yatay, kucuk), dik)
    }

    private fun tekYonOlustur(
        context: Context,
        depo: Depo,
        olcu: Pair<Int, Int>,
        kucuk: Boolean,
    ): RemoteViews {
        val (genislikDp, yukseklikDp) = olcu
        val tema = depo.tema
        val yogunluk = context.resources.displayMetrics.density
        val arkaplan = arkaplanCiz(genislikDp, yukseklikDp, kucuk, yogunluk, tema)
        return if (kucuk) {
            kucukOlustur(context, depo, tema, arkaplan)
        } else {
            buyukOlustur(context, depo, tema, arkaplan, genislikDp, yukseklikDp)
        }
    }

    private fun uygulamayiAcIntent(context: Context): PendingIntent = PendingIntent.getActivity(
        context, 0, Intent(context, MainActivity::class.java),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    private fun yenileIntent(context: Context): PendingIntent = PendingIntent.getBroadcast(
        context, 1,
        Intent(context, CheckpaperWidget::class.java).setAction(CheckpaperWidget.ACTION_YENILE),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    private fun kucukOlustur(
        context: Context,
        depo: Depo,
        tema: Tema,
        arkaplan: Bitmap,
    ): RemoteViews {
        val v = RemoteViews(context.packageName, R.layout.widget_ozet_kucuk)
        v.setOnClickPendingIntent(R.id.w_kok, uygulamayiAcIntent(context))
        v.setImageViewBitmap(R.id.w_arkaplan, arkaplan)

        if (!depo.eslesmisMi()) {
            v.setViewVisibility(R.id.w_icerik, View.GONE)
            mesaj(v, "Önce uygulamada cihaz anahtarıyla eşleştir.")
            return v
        }
        val ozet = IsaretKuyrugu.optimistikOzet(depo.widgetOzeti, depo.bekleyenIsaretlerJson)
        if (ozet == null) {
            v.setViewVisibility(R.id.w_icerik, View.GONE)
            mesaj(v, depo.widgetDurumu ?: "Güncelleniyor…")
            return v
        }

        v.setViewVisibility(R.id.w_mesaj, View.GONE)
        v.setViewVisibility(R.id.w_icerik, View.VISIBLE)
        // Küçük widget yalnızca iki şey söyler: seri ve sıradaki iş.
        val (etiket, siradaki) = SehirHesabi.siradakiIs(ozet)
        v.setTextViewText(R.id.w_seri, WidgetMetni.zincirMetni(ozet))
        v.setTextColor(R.id.w_seri, tema.vurgu)
        v.setTextViewText(R.id.w_siradaki_etiket, etiket)
        v.setTextColor(R.id.w_siradaki_etiket, if (etiket == "Gecikti") SehirRenk.MERCAN else tema.soluk)
        v.setTextViewText(R.id.w_siradaki, siradaki)
        return v
    }

    private fun buyukOlustur(
        context: Context,
        depo: Depo,
        tema: Tema,
        arkaplan: Bitmap,
        genislikDp: Int,
        yukseklikDp: Int,
    ): RemoteViews {
        val v = RemoteViews(context.packageName, R.layout.widget_ozet)
        v.setOnClickPendingIntent(R.id.w_kok, uygulamayiAcIntent(context))
        v.setOnClickPendingIntent(R.id.w_yenile, yenileIntent(context))
        v.setImageViewBitmap(R.id.w_arkaplan, arkaplan)

        for (i in SATIRLAR.indices) v.setViewVisibility(SATIRLAR[i], View.GONE)
        for (id in GOREV_SATIRLARI) v.setViewVisibility(id, View.GONE)
        v.setViewVisibility(R.id.w_gorevler, View.GONE)
        v.setViewVisibility(R.id.w_gorev_fazla, View.GONE)
        v.setViewVisibility(R.id.w_mesaj, View.GONE)
        v.setViewVisibility(R.id.w_bos, View.GONE)
        v.setViewVisibility(R.id.w_fazla, View.GONE)
        v.setViewVisibility(R.id.w_guncelleme, View.GONE)

        if (!depo.eslesmisMi()) {
            v.setTextViewText(R.id.w_baslik_sol, "Checkpaper")
            v.setViewVisibility(R.id.w_govde, View.GONE)
            mesaj(v, "Önce uygulamada cihaz anahtarıyla eşleştir.")
            return v
        }
        val ozet = IsaretKuyrugu.optimistikOzet(depo.widgetOzeti, depo.bekleyenIsaretlerJson)
        if (ozet == null) {
            v.setTextViewText(R.id.w_baslik_sol, "Checkpaper")
            v.setViewVisibility(R.id.w_govde, View.GONE)
            mesaj(v, depo.widgetDurumu ?: "Güncelleniyor…")
            return v
        }

        v.setTextViewText(R.id.w_baslik_sol, WidgetMetni.baslikMetni(ozet))
        v.setTextColor(R.id.w_baslik_sol, Tema.YAZI)
        v.setViewVisibility(R.id.w_govde, View.VISIBLE)
        v.setImageViewBitmap(R.id.w_halka, halkaCiz(HALKA_BUYUK_PX, ozet, tema))

        val ustNot = WidgetMetni.ustNot(depo.widgetDurumu, ozet.hesapMs, ZoneId.systemDefault())
        v.setTextViewText(R.id.w_guncelleme, ustNot)
        v.setTextColor(R.id.w_guncelleme, if (ustNot.startsWith("⚠")) Tema.TURUNCU else tema.soluk)
        v.setViewVisibility(R.id.w_guncelleme, View.VISIBLE)

        val (gosterilen, gizlenen) = WidgetMetni.satirPlani(ozet.kartlar.size)
        val kartlar = ozet.kartlar.take(gosterilen)
        for ((i, kart) in kartlar.withIndex()) {
            val hedefRengi = tema.hedefRengi(i)
            val cubukRengi = WidgetMetni.cubukRengi(kart, i, tema)
            val tamam = Tempo.tamamMi(kart)
            val asim = WidgetMetni.cubukTuru(kart) == "asim"

            v.setViewVisibility(SATIRLAR[i], View.VISIBLE)
            v.setImageViewBitmap(NOKTALAR[i], noktaCiz(hedefRengi, tamam))
            v.setTextViewText(BASLIKLAR[i], WidgetMetni.satirBasligi(kart))
            v.setTextColor(BASLIKLAR[i], if (tamam) tema.soluk else Tema.YAZI)
            v.setTextViewText(DEGERLER[i], WidgetMetni.satirDegeri(kart))
            v.setTextColor(
                DEGERLER[i],
                when {
                    asim -> Tema.KIRMIZI
                    tamam -> saydam(tema.soluk, 0xB8)
                    else -> tema.soluk
                },
            )
            v.setImageViewBitmap(CUBUKLAR[i], cubukCiz(kart.oran, cubukRengi, tamam))
        }
        if (gizlenen > 0) {
            v.setTextViewText(R.id.w_fazla, WidgetMetni.fazlaMetni(gizlenen))
            v.setViewVisibility(R.id.w_fazla, View.VISIBLE)
        }
        if (kartlar.isEmpty()) {
            v.setTextViewText(R.id.w_bos, depo.widgetDurumu ?: "Bugün için görünen günlük hedef yok.")
            v.setViewVisibility(R.id.w_bos, View.VISIBLE)
        }

        val gorevOzeti = ozet.gorevOzeti
        val gorevPlani = PanoYerlesimi.widgetGorevPlani(
            genislikDp = genislikDp,
            yukseklikDp = yukseklikDp,
            acikGorevSayisi = gorevOzeti.aciklar.size,
            toplamGorevSayisi = gorevOzeti.toplam,
        )
        if (gorevPlani.goster) {
            v.setViewVisibility(R.id.w_gorevler, View.VISIBLE)
            v.setTextViewText(R.id.w_gorev_baslik, WidgetMetni.gorevBaslikMetni(gorevOzeti))
            v.setTextColor(R.id.w_gorev_baslik, tema.soluk)
            for ((i, gorev) in gorevOzeti.aciklar.take(gorevPlani.gosterilenSatir).withIndex()) {
                v.setViewVisibility(GOREV_SATIRLARI[i], View.VISIBLE)
                v.setTextViewText(GOREV_SATIRLARI[i], WidgetMetni.gorevSatirMetni(gorev))
                v.setTextColor(GOREV_SATIRLARI[i], WidgetMetni.gorevSatirRengi(gorev))
            }
            if (gorevPlani.fazlaSatir > 0) {
                v.setTextViewText(R.id.w_gorev_fazla, WidgetMetni.gorevFazlaMetni(gorevPlani.fazlaSatir))
                v.setViewVisibility(R.id.w_gorev_fazla, View.VISIBLE)
            }
        }
        return v
    }

    private fun mesaj(v: RemoteViews, metin: String) {
        v.setTextViewText(R.id.w_mesaj, metin)
        v.setViewVisibility(R.id.w_mesaj, View.VISIBLE)
    }

    // ------------------------------------------------------------------ Çizim (Bitmap)

    private fun arkaplanCiz(
        genislikDp: Int,
        yukseklikDp: Int,
        kucuk: Boolean,
        yogunluk: Float,
        tema: Tema,
    ): Bitmap {
        val (w, h) = WidgetMetni.arkaplanOlcusu(genislikDp, yukseklikDp, kucuk, yogunluk)
        val wDp = if (genislikDp > 0) genislikDp else if (kucuk) 130 else 280
        val pxPerDp = w.toFloat() / wDp.toFloat()
        val r = (KOSE_YARICAPI_DP * pxPerDp).coerceAtMost(min(w, h) / 2f)

        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val kutu = RectF(0f, 0f, w.toFloat(), h.toFloat())
        val firca = Paint(Paint.ANTI_ALIAS_FLAG)

        if (tema == Tema.SEHIR) {
            c.clipPath(Path().apply { addRoundRect(kutu, r, r, Path.Direction.CW) })
            SehirZemini().apply { hazirla(w.toFloat(), h.toFloat(), pxPerDp) }.ciz(c)
            // Yazılar rahat okunsun diye arka plan biraz koyulur.
            c.drawColor(0x59071A33)
            return bmp
        }

        // Zemin doğrusal geçişi (üst-sol -> alt-sağ)
        firca.shader = LinearGradient(
            0f, 0f, w.toFloat(), h.toFloat(),
            intArrayOf(tema.zemin1, tema.zemin2, tema.zemin3),
            floatArrayOf(0f, 0.45f, 1f),
            Shader.TileMode.CLAMP,
        )
        c.drawRoundRect(kutu, r, r, firca)

        // Temanın üç radyal ışık lekesi
        val buyuk = maxOf(w, h).toFloat()
        isikCiz(c, kutu, r, firca, w * 0.14f, h * 0.20f, buyuk * 0.58f, tema.isik1)
        isikCiz(c, kutu, r, firca, w * 0.40f, h * 0.92f, buyuk * 0.50f, tema.isik2)
        isikCiz(c, kutu, r, firca, w * 0.88f, h * 0.28f, buyuk * 0.60f, tema.isik3)

        // İnce cam parıltısı
        firca.shader = LinearGradient(
            0f, 0f, w * 0.35f, h.toFloat(),
            0x14FFFFFF, 0x05FFFFFF,
            Shader.TileMode.CLAMP,
        )
        c.drawRoundRect(kutu, r, r, firca)

        // İnce 1dp cam kenarlığı
        val kenarKalinlik = maxOf(1f, pxPerDp)
        val yari = kenarKalinlik / 2f
        val kenarFirca = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = kenarKalinlik
            color = Tema.CAM_KENAR
        }
        c.drawRoundRect(
            RectF(yari, yari, w - yari, h - yari),
            (r - yari).coerceAtLeast(0f),
            (r - yari).coerceAtLeast(0f),
            kenarFirca,
        )
        return bmp
    }

    private fun isikCiz(
        c: Canvas,
        kutu: RectF,
        r: Float,
        firca: Paint,
        cx: Float,
        cy: Float,
        yaricap: Float,
        renk: Int,
    ) {
        firca.shader = RadialGradient(
            cx, cy, yaricap.coerceAtLeast(1f),
            renk, saydam(renk, 0),
            Shader.TileMode.CLAMP,
        )
        c.drawRoundRect(kutu, r, r, firca)
    }

    private fun halkaCiz(boyutPx: Int, ozet: WidgetOzeti, tema: Tema): Bitmap {
        val bmp = Bitmap.createBitmap(boyutPx, boyutPx, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val cx = boyutPx / 2f
        val cy = boyutPx / 2f
        val disR = boyutPx * 0.44f

        val halkalar = ozet.kartlar.take(EN_COK_HALKA)
        val n = halkalar.size
        val kalinlik: Float
        val adim: Float
        when {
            n <= 3 -> {
                kalinlik = boyutPx * 0.052f
                adim = boyutPx * 0.072f
            }
            n == 4 -> {
                kalinlik = boyutPx * 0.044f
                adim = boyutPx * 0.060f
            }
            n == 5 -> {
                kalinlik = boyutPx * 0.038f
                adim = boyutPx * 0.052f
            }
            else -> {
                kalinlik = boyutPx * 0.033f
                adim = boyutPx * 0.045f
            }
        }

        val rayFirca = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = kalinlik
        }
        val pariltiFirca = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = kalinlik * 1.55f
            strokeCap = Paint.Cap.ROUND
        }
        val dolguFirca = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = kalinlik
            strokeCap = Paint.Cap.ROUND
        }

        if (n == 0) {
            rayFirca.color = saydam(tema.vurgu, 0x2E)
            c.drawCircle(cx, cy, disR * 0.90f, rayFirca)
        } else {
            for ((i, kart) in halkalar.withIndex()) {
                val r = disR - i * adim
                val renk = tema.hedefRengi(i)
                val oran = WidgetMetni.halkaOrani(kart)

                rayFirca.color = saydam(renk, 0x26)
                c.drawCircle(cx, cy, r, rayFirca)

                if (oran > 0f) {
                    val oval = RectF(cx - r, cy - r, cx + r, cy + r)
                    val aci = (oran * 360f).coerceAtLeast(3f)
                    pariltiFirca.color = saydam(renk, 0x33)
                    c.drawArc(oval, -90f, aci, false, pariltiFirca)
                    dolguFirca.color = renk
                    c.drawArc(oval, -90f, aci, false, dolguFirca)
                }
            }
        }

        val icBosluk = if (n == 0) disR * 0.78f else (disR - (n - 1) * adim - kalinlik * 0.6f)
        val sayiMetni = ozet.zincir.toString()
        val sayiOlcek = when {
            sayiMetni.length <= 2 -> 0.92f
            sayiMetni.length == 3 -> 0.72f
            else -> 0.58f
        }
        val sayiFirca = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Tema.YAZI
            textAlign = Paint.Align.CENTER
            textSize = (icBosluk * sayiOlcek).coerceAtLeast(boyutPx * 0.12f)
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        }
        val gunFirca = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = tema.vurgu
            textAlign = Paint.Align.CENTER
            textSize = (icBosluk * 0.27f).coerceAtLeast(boyutPx * 0.055f)
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            letterSpacing = 0.14f
        }
        val sayiYuk = -sayiFirca.fontMetrics.ascent * 0.74f
        val gunYuk = -gunFirca.fontMetrics.ascent * 0.74f
        val ara = icBosluk * 0.13f
        val ust = cy - (sayiYuk + ara + gunYuk) / 2f
        val sayiY = ust + sayiYuk
        val gunY = sayiY + ara + gunYuk
        c.drawText(sayiMetni, cx, sayiY, sayiFirca)
        c.drawText("GÜN", cx, gunY, gunFirca)
        return bmp
    }

    private fun cubukCiz(oran: Int, renk: Int, soluk: Boolean): Bitmap {
        val w = CUBUK_GENISLIK_PX
        val h = CUBUK_YUKSEKLIK_PX
        val r = h / 2f
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val firca = Paint(Paint.ANTI_ALIAS_FLAG)

        firca.color = 0x1FFFFFFF
        c.drawRoundRect(RectF(0f, 0f, w.toFloat(), h.toFloat()), r, r, firca)

        val yuzde = oran.coerceIn(0, 100)
        if (yuzde > 0) {
            val dolguW = (w * yuzde / 100f).coerceAtLeast(h.toFloat())
            val sonRenk = if (soluk) saydam(renk, 0xA8) else renk
            val basRenk = karart(sonRenk, 0.70f)
            // Gölgelendirici fırçanın saydamlığıyla çarpılır; izin saydamlığı kalırsa dolgu görünmez.
            firca.color = 0xFFFFFFFF.toInt()
            firca.shader = LinearGradient(0f, 0f, dolguW, 0f, basRenk, sonRenk, Shader.TileMode.CLAMP)
            c.drawRoundRect(RectF(0f, 0f, dolguW, h.toFloat()), r, r, firca)
        }
        return bmp
    }

    private fun noktaCiz(renk: Int, soluk: Boolean): Bitmap {
        val s = NOKTA_PX
        val merkez = s / 2f
        val bmp = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val firca = Paint(Paint.ANTI_ALIAS_FLAG)
        if (!soluk) {
            firca.shader = RadialGradient(
                merkez, merkez, merkez,
                saydam(renk, 0x70), saydam(renk, 0),
                Shader.TileMode.CLAMP,
            )
            c.drawCircle(merkez, merkez, merkez, firca)
            firca.shader = null
        }
        firca.color = if (soluk) saydam(renk, 0x99) else renk
        c.drawCircle(merkez, merkez, s * 0.29f, firca)
        return bmp
    }

    private fun saydam(renk: Int, alfa: Int): Int =
        (renk and 0x00FFFFFF) or (alfa.coerceIn(0, 255) shl 24)

    private fun karart(renk: Int, carpan: Float): Int = Color.argb(
        Color.alpha(renk),
        (Color.red(renk) * carpan).toInt().coerceIn(0, 255),
        (Color.green(renk) * carpan).toInt().coerceIn(0, 255),
        (Color.blue(renk) * carpan).toInt().coerceIn(0, 255),
    )
}

/** Widget verisini yenileme: periyodik eşitleme içinden ya da widget'taki düğmeden. */
object WidgetYenileyici {
    private const val IS_ADI = "checkpaper_widget_yenile"

    /**
     * Eşleşmişse özeti çeker, hesaplar, önbelleğe yazar ve (varsa) widget'ları çizer. Ana ekran panosu ve
     * akıllı bildirimler de bu önbelleği okuduğundan widget yerleştirilmemiş olsa da çalışır. Ağ çağrısı yapar.
     */
    fun yenile(context: Context, simdiMs: Long = System.currentTimeMillis()): String? {
        val depo = Depo(context)
        val adres = depo.sunucuAdresi
        val anahtar = depo.anahtar
        if (adres == null || anahtar == null) return null
        val basarili = WidgetEsitleyici(HttpHedefKaynagi(), depo).calistir(adres, anahtar, simdiMs)
        WidgetGoruntusu.hepsiniCiz(context)
        return if (basarili) null else depo.widgetDurumu
    }

    /** Widget dokunuşu / yerleştirme: ayrı bir tek seferlik iş (WorkManager, ağ varken). */
    fun hemen(context: Context) {
        val istek = OneTimeWorkRequest.Builder(WidgetYenilemeIsi::class.java).build()
        WorkManager.getInstance(context.applicationContext)
            .enqueueUniqueWork(IS_ADI, androidx.work.ExistingWorkPolicy.REPLACE, istek)
    }
}

class WidgetYenilemeIsi(context: Context, parametreler: WorkerParameters) : Worker(context, parametreler) {
    override fun doWork(): Result {
        try {
            WidgetYenileyici.yenile(applicationContext)
        } catch (e: Exception) {
            val depo = Depo(applicationContext)
            depo.widgetDurumu = "Güncellenemedi: ${e.javaClass.simpleName}"
            WidgetGoruntusu.hepsiniCiz(applicationContext)
        }
        return Result.success()
    }
}
