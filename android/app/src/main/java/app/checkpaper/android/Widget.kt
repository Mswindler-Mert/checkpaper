package app.checkpaper.android

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.widget.RemoteViews
import androidx.work.OneTimeWorkRequest
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.io.IOException
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import org.json.JSONException
import org.json.JSONObject

/** Widget metinleri ve çubuk renkleri (Android bağımsız, birim testli). */
object WidgetMetni {
    /** Ana ekranda en çok bu kadar hedef satırı gösterilir (layout'taki yuva sayısı). */
    const val EN_COK_SATIR = 6

    /** `tam`, `bronz`, `devam`, `asim`: layout'taki dört çubuk çeşidinden hangisi. */
    fun cubukTuru(kart: WidgetKarti): String {
        if (kart.yon == "en_cok") {
            return when (kart.sonuc) {
                "yok" -> "asim"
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

    fun zincirMetni(ozet: WidgetOzeti): String = "🔥 ${ozet.zincir} gün"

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
        val ek = if (kart.yon == "en_cok") "≤ " else ""
        return "${kart.degerMetni} / $ek${kart.limitMetni}$birim"
    }

    /** `HH:mm` biçiminde güncelleme saati metni; ör. `Güncellendi 14:32`. */
    fun guncellemeMetni(hesapMs: Long, zone: ZoneId): String =
        "Güncellendi " + DateTimeFormatter.ofPattern("HH:mm").format(Instant.ofEpochMilli(hesapMs).atZone(zone))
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

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == ACTION_YENILE) {
            val depo = Depo(context)
            if (depo.eslesmisMi()) {
                depo.widgetDurumu = "Güncelleniyor…"
                WidgetGoruntusu.hepsiniCiz(context)
                WidgetYenileyici.hemen(context)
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
        R.id.w_satir0, R.id.w_satir1, R.id.w_satir2, R.id.w_satir3, R.id.w_satir4, R.id.w_satir5,
    )
    private val BASLIKLAR = intArrayOf(
        R.id.w_baslik0, R.id.w_baslik1, R.id.w_baslik2, R.id.w_baslik3, R.id.w_baslik4, R.id.w_baslik5,
    )
    private val DEGERLER = intArrayOf(
        R.id.w_deger0, R.id.w_deger1, R.id.w_deger2, R.id.w_deger3, R.id.w_deger4, R.id.w_deger5,
    )
    private val CUBUKLAR: Array<IntArray> = arrayOf(
        intArrayOf(R.id.w_bar0_tam, R.id.w_bar0_bronz, R.id.w_bar0_devam, R.id.w_bar0_asim),
        intArrayOf(R.id.w_bar1_tam, R.id.w_bar1_bronz, R.id.w_bar1_devam, R.id.w_bar1_asim),
        intArrayOf(R.id.w_bar2_tam, R.id.w_bar2_bronz, R.id.w_bar2_devam, R.id.w_bar2_asim),
        intArrayOf(R.id.w_bar3_tam, R.id.w_bar3_bronz, R.id.w_bar3_devam, R.id.w_bar3_asim),
        intArrayOf(R.id.w_bar4_tam, R.id.w_bar4_bronz, R.id.w_bar4_devam, R.id.w_bar4_asim),
        intArrayOf(R.id.w_bar5_tam, R.id.w_bar5_bronz, R.id.w_bar5_devam, R.id.w_bar5_asim),
    )
    private val TURLER = arrayOf("tam", "bronz", "devam", "asim")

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
        val gorunum = olustur(context, depo)
        for (id in idler) yonetici.updateAppWidget(id, gorunum)
    }

    private fun olustur(context: Context, depo: Depo): RemoteViews {
        val v = RemoteViews(context.packageName, R.layout.widget_ozet)

        val uygulamayiAc = PendingIntent.getActivity(
            context, 0, Intent(context, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        v.setOnClickPendingIntent(R.id.w_kok, uygulamayiAc)
        val yenile = PendingIntent.getBroadcast(
            context, 1,
            Intent(context, CheckpaperWidget::class.java).setAction(CheckpaperWidget.ACTION_YENILE),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        v.setOnClickPendingIntent(R.id.w_yenile, yenile)

        for (i in SATIRLAR.indices) v.setViewVisibility(SATIRLAR[i], android.view.View.GONE)
        v.setViewVisibility(R.id.w_mesaj, android.view.View.GONE)

        if (!depo.eslesmisMi()) {
            v.setTextViewText(R.id.w_zincir, "Checkpaper")
            v.setTextViewText(R.id.w_alt, "")
            mesaj(v, "Önce uygulamada cihaz anahtarıyla eşleştir.")
            return v
        }
        val ozet = WidgetOzeti.jsondan(depo.widgetOzeti)
        if (ozet == null) {
            v.setTextViewText(R.id.w_zincir, "Checkpaper")
            v.setTextViewText(R.id.w_alt, "")
            mesaj(v, depo.widgetDurumu ?: "Güncelleniyor…")
            return v
        }

        v.setTextViewText(R.id.w_zincir, WidgetMetni.zincirMetni(ozet))
        v.setTextViewText(R.id.w_alt, WidgetMetni.altMetni(ozet))

        val kartlar = ozet.kartlar.take(WidgetMetni.EN_COK_SATIR)
        for ((i, kart) in kartlar.withIndex()) {
            v.setViewVisibility(SATIRLAR[i], android.view.View.VISIBLE)
            v.setTextViewText(BASLIKLAR[i], WidgetMetni.satirBasligi(kart))
            v.setTextViewText(DEGERLER[i], WidgetMetni.satirDegeri(kart))
            v.setTextColor(DEGERLER[i], if (kart.sonuc == "yok" && kart.yon == "en_cok") Color.parseColor("#EF4444") else Color.parseColor("#A1A1AA"))
            val tur = WidgetMetni.cubukTuru(kart)
            for ((k, ad) in TURLER.withIndex()) {
                val gorunur = ad == tur
                v.setViewVisibility(CUBUKLAR[i][k], if (gorunur) android.view.View.VISIBLE else android.view.View.GONE)
                if (gorunur) v.setProgressBar(CUBUKLAR[i][k], 100, kart.oran, false)
            }
        }
        if (kartlar.isEmpty()) mesaj(v, "Bugün için görünen günlük hedef yok.")

        val not = depo.widgetDurumu
        if (not != null) {
            mesaj(v, not)
        } else if (kartlar.isNotEmpty()) {
            mesaj(v, WidgetMetni.guncellemeMetni(ozet.hesapMs, ZoneId.systemDefault()))
        }
        return v
    }

    private fun mesaj(v: RemoteViews, metin: String) {
        v.setTextViewText(R.id.w_mesaj, metin)
        v.setViewVisibility(R.id.w_mesaj, android.view.View.VISIBLE)
    }
}

/** Widget verisini yenileme: periyodik eşitleme içinden ya da widget'taki düğmeden. */
object WidgetYenileyici {
    private const val IS_ADI = "checkpaper_widget_yenile"

    /** Eşleşmişse ve en az bir widget yerleştirilmişse çeker, hesaplar ve çizer. Ağ çağrısı yapar. */
    fun yenile(context: Context, simdiMs: Long = System.currentTimeMillis()): String? {
        if (!WidgetGoruntusu.varMi(context)) return null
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
