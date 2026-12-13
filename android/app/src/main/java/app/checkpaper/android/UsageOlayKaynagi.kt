package app.checkpaper.android

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context

/**
 * `UsageStatsManager.queryEvents` ile yalnızca izlenen uygulamaların ön plan/arka plan olaylarını ve ekran
 * kapanma/cihaz kapanma olaylarını okur. Pencere başlığı, içerik ya da başka uygulama bilgisi alınmaz.
 */
class UsageOlayKaynagi(context: Context) : OlayKaynagi {
    private val baglam = context.applicationContext

    override fun olaylar(baslangicMs: Long, bitisMs: Long): List<OlayKaydi> {
        val yonetici = baglam.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val akis = yonetici.queryEvents(baslangicMs, bitisMs)
        val olay = UsageEvents.Event()
        val sonuc = ArrayList<OlayKaydi>()

        while (akis.hasNextEvent()) {
            akis.getNextEvent(olay)
            when (olay.eventType) {
                ACTIVITY_RESUMED, ACTIVITY_PAUSED -> {
                    val paket: String = olay.packageName ?: continue
                    if (Uygulamalar.kategori(paket) == null) continue
                    val tur = if (olay.eventType == ACTIVITY_RESUMED) {
                        OlayTuru.ON_PLANA
                    } else {
                        OlayTuru.ARKA_PLANA
                    }
                    sonuc.add(OlayKaydi(paket, olay.className ?: "", tur, olay.timeStamp))
                }

                UsageEvents.Event.SCREEN_NON_INTERACTIVE ->
                    sonuc.add(OlayKaydi("", "", OlayTuru.EKRAN_KAPANDI, olay.timeStamp))

                UsageEvents.Event.DEVICE_SHUTDOWN ->
                    sonuc.add(OlayKaydi("", "", OlayTuru.CIHAZ_KAPANDI, olay.timeStamp))
            }
        }
        return sonuc
    }

    private companion object {
        // API 29'da ACTIVITY_RESUMED / ACTIVITY_PAUSED adını alan, API 28'de MOVE_TO_FOREGROUND /
        // MOVE_TO_BACKGROUND olan olay türleri (değerleri aynıdır: 1 ve 2).
        const val ACTIVITY_RESUMED = 1
        const val ACTIVITY_PAUSED = 2
    }
}
