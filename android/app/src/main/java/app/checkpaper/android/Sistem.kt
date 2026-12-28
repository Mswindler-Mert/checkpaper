package app.checkpaper.android

import android.Manifest
import android.app.AppOpsManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.PowerManager
import android.os.Process
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequest
import androidx.work.PeriodicWorkRequest
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

/** Kullanım erişimi (UsageStats) izni durumu. İzin yalnızca Ayarlar'dan açılabilir. */
object KullanimIzni {
    // AppOpsManager.OPSTR_GET_USAGE_STATS sabitinin değeri; API 28'de genel sabit olmadığından düz metin.
    private const val ISLEM_KULLANIM_ISTATISTIGI = "android:get_usage_stats"

    @Suppress("DEPRECATION")
    fun verilmisMi(context: Context): Boolean {
        val islemler = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mod = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            islemler.unsafeCheckOpNoThrow(
                ISLEM_KULLANIM_ISTATISTIGI,
                Process.myUid(),
                context.packageName,
            )
        } else {
            islemler.checkOpNoThrow(
                ISLEM_KULLANIM_ISTATISTIGI,
                Process.myUid(),
                context.packageName,
            )
        }
        if (mod == AppOpsManager.MODE_DEFAULT) {
            return context.checkCallingOrSelfPermission(Manifest.permission.PACKAGE_USAGE_STATS) ==
                PackageManager.PERMISSION_GRANTED
        }
        return mod == AppOpsManager.MODE_ALLOWED
    }
}

/** Pil optimizasyonu muafiyeti: durum okunur, ayar ekranı sistem kısayoluyla açılır. */
object PilKisitlamasi {
    fun kisitsizMi(context: Context): Boolean {
        val guc = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        return guc.isIgnoringBatteryOptimizations(context.packageName)
    }
}

/** `HttpURLConnection` ile sade POST (ek HTTP kütüphanesi yok). */
class HttpEsitlemeIstemcisi : EsitlemeIstemcisi {
    @Throws(IOException::class)
    override fun gonder(adres: String, anahtar: String, govde: String): SunucuYaniti {
        val baglanti = URL(adres).openConnection() as HttpURLConnection
        try {
            baglanti.requestMethod = "POST"
            baglanti.connectTimeout = 15_000
            baglanti.readTimeout = 20_000
            baglanti.instanceFollowRedirects = false
            baglanti.doOutput = true
            baglanti.setRequestProperty("content-type", "application/json; charset=utf-8")
            baglanti.setRequestProperty("x-checkpaper-anahtar", anahtar)
            baglanti.outputStream.use { it.write(govde.toByteArray(Charsets.UTF_8)) }

            val kod = baglanti.responseCode
            val akis = if (kod in 200..299) baglanti.inputStream else baglanti.errorStream
            val metin = akis?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            return SunucuYaniti(kod, metin.take(2_000))
        } finally {
            baglanti.disconnect()
        }
    }
}

/** `arkaplan` ucundan salt okunur hedef verisini çeker (GET, `x-checkpaper-anahtar` başlığı). */
class HttpHedefKaynagi : HedefKaynagi {
    @Throws(IOException::class)
    override fun cek(adres: String, anahtar: String): SunucuYaniti {
        val baglanti = URL(adres).openConnection() as HttpURLConnection
        try {
            baglanti.requestMethod = "GET"
            baglanti.connectTimeout = 15_000
            baglanti.readTimeout = 20_000
            baglanti.instanceFollowRedirects = false
            baglanti.setRequestProperty("x-checkpaper-anahtar", anahtar)
            baglanti.setRequestProperty("accept", "application/json")

            val kod = baglanti.responseCode
            val akis = if (kod in 200..299) baglanti.inputStream else baglanti.errorStream
            val metin = akis?.bufferedReader(Charsets.UTF_8)?.use { okuyucu ->
                // Yanıt boyutu sınırlı: en çok 8 MiB okunur (olağan yanıt yüzlerce KB).
                val tampon = CharArray(8192)
                val sb = StringBuilder()
                while (sb.length < EN_FAZLA_YANIT) {
                    val n = okuyucu.read(tampon)
                    if (n < 0) break
                    sb.append(tampon, 0, n)
                }
                sb.toString()
            }.orEmpty()
            return SunucuYaniti(kod, metin)
        } finally {
            baglanti.disconnect()
        }
    }

    private companion object {
        const val EN_FAZLA_YANIT = 8 * 1024 * 1024
    }
}

/** WorkManager zamanlaması ve ortak "şimdi eşitle" girişi. */
object EsitlemeYonetici {
    private const val IS_ADI = "checkpaper_periyodik_esitleme"
    private const val KUYRUK_IS_ADI = "checkpaper_isaret_kuyrugu_esitleme"

    /** 15 dakikada bir (WorkManager'ın alt sınırı), ağ varken. Zaten planlıysa dokunmaz (KEEP). */
    fun planla(context: Context) {
        val kisit = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
        val istek = PeriodicWorkRequest.Builder(EsitlemeIsi::class.java, 15, TimeUnit.MINUTES)
            .setConstraints(kisit)
            .build()
        WorkManager.getInstance(context.applicationContext)
            .enqueueUniquePeriodicWork(IS_ADI, ExistingPeriodicWorkPolicy.KEEP, istek)
    }

    /** Çevrimdışı işaret kuyruğu için ağ bağlantısı geldiğinde çalışacak tek seferlik iş planlar. */
    fun kuyrukIcinPlanla(context: Context) {
        val kisit = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
        val istek = OneTimeWorkRequest.Builder(EsitlemeIsi::class.java)
            .setConstraints(kisit)
            .build()
        WorkManager.getInstance(context.applicationContext)
            .enqueueUniqueWork(KUYRUK_IS_ADI, ExistingWorkPolicy.REPLACE, istek)
    }

    fun planiKaldir(context: Context) {
        val yonetici = WorkManager.getInstance(context.applicationContext)
        yonetici.cancelUniqueWork(IS_ADI)
        yonetici.cancelUniqueWork(KUYRUK_IS_ADI)
    }

    /**
     * Eşleşmemişse `null`. Ağ çağrısı yapar: ana iş parçacığında çağrılmamalı.
     * Sıra: (1) kullanım oturumları, (2) Health Connect, (3) limit bildirimleri, (4) özet + widget,
     * (5) akıllı bildirimler, (6) görev hatırlatmaları. (2)-(6) kendi hatalarını
     * ana ekrandaki durum notlarına yazar ve (1)'in sonucunu asla etkilemez.
     */
    fun calistir(context: Context, arkaPlan: Boolean = true): EsitlemeSonucu? {
        val depo = Depo(context)
        val adres = depo.sunucuAdresi
        val anahtar = depo.anahtar
        if (adres == null || anahtar == null) return null
        val istemci = HttpEsitlemeIstemcisi()
        val esitleyici = Esitleyici(
            kaynak = UsageOlayKaynagi(context),
            istemci = istemci,
            depo = depo,
            isaretKuyrugu = depo,
            izinVarMi = { KullanimIzni.verilmisMi(context) },
        )
        val simdi = System.currentTimeMillis()
        val sonuc = esitleyici.esitle(adres, anahtar, simdi)

        depo.saglikDurumu = guvenli("Health Connect") {
            SaglikEsitleyici(HealthConnectKaynagi(context), istemci, depo)
                .esitle(adres, anahtar, System.currentTimeMillis(), arkaPlan)
        }
        depo.bildirimDurumu = guvenli("Bildirim") {
            if (!Bildirimci.izinVarMi(context)) {
                "Bildirim izni kapalı"
            } else {
                LimitUyarilari(HttpHedefKaynagi(), depo, depo, Bildirimci.hazirla(context))
                    .calistir(adres, anahtar, System.currentTimeMillis())
            }
        }
        // Özet (ana ekran panosu, widget ve akıllı bildirimler aynı önbelleği okur); kendi hatasını yakalar.
        guvenli("Özet") { WidgetYenileyici.yenile(context, System.currentTimeMillis()) }
        // Akşam hatırlatması ve gün sonu özeti: yalnızca önbellekteki özeti okur, ağa çıkmaz.
        guvenli("Akıllı bildirim") { AkilliBildirimler.calistir(context, System.currentTimeMillis()) }
        // Görev hatırlatmaları (sabah özeti ve son tarih): yalnızca önbellekteki özeti okur, ağa çıkmaz.
        guvenli("Görev hatırlatma") { GorevBildirimleri.calistir(context, System.currentTimeMillis()) }
        return sonuc
    }

    /** Yan görevlerdeki beklenmeyen istisnayı ana eşitlemeye taşımadan kısa nota çevirir. */
    private fun guvenli(ad: String, islem: () -> String?): String? = try {
        islem()
    } catch (e: Exception) {
        "$ad: ${e.javaClass.simpleName}"
    } catch (e: LinkageError) {
        "$ad: ${e.javaClass.simpleName}"
    }
}

class EsitlemeIsi(context: Context, parametreler: WorkerParameters) : Worker(context, parametreler) {
    override fun doWork(): Result {
        // Sonuç Depo'ya yazılır (ana ekran okur). Periyodik iş her durumda 15 dk sonra yeniden çalışır.
        EsitlemeYonetici.calistir(applicationContext)
        return Result.success()
    }
}
