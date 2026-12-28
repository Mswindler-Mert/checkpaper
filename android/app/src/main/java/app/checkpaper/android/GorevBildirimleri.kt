package app.checkpaper.android

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent

/**
 * Görev hatırlatmaları: sabah özeti (09:00–12:00) ve son tarih yaklaşınca (24s / 3s).
 * Önbellekteki özeti (`Depo.widgetOzeti`) okur, ağa çıkmaz ve mevcut `akilli_bildirimler` kanalını
 * kullanır. Karar mantığı saf JVM'de `GorevHatirlatmaKarari`ndadır.
 */
object GorevBildirimleri {
    fun calistir(context: Context, simdiMs: Long): String? {
        val depo = Depo(context)
        if (!depo.gorevHatirlatma) return "Görev hatırlatma: kapalı"
        if (!depo.eslesmisMi()) return null
        if (!Bildirimci.izinVarMi(context)) return "Görev hatırlatma: izin kapalı"

        val ozet = WidgetOzeti.jsondan(depo.widgetOzeti) ?: return null
        if (ozet.hesapMs <= 0L || simdiMs - ozet.hesapMs > GorevHatirlatmaKarari.OZET_EN_FAZLA_YAS_MS) {
            return null
        }

        depo.gorevGecmisiniTemizle(ozet.bugun, simdiMs)
        val zone = Gorevler.saatDilimiCoz(ozet.gorevOzeti.saatDilimi)
        val bildirimler = GorevHatirlatmaKarari.karar(ozet, simdiMs, depo, zone)
        if (bildirimler.isEmpty()) return null

        var gosterilen = 0
        var basarisiz = false
        for (bildirim in bildirimler) {
            if (goster(context, bildirim)) {
                depo.gorevBildirildiIsaretle(bildirim.isaretlenecekAnahtarlar)
                gosterilen += 1
            } else {
                basarisiz = true
            }
        }
        return when {
            basarisiz && gosterilen == 0 -> "Görev hatırlatma: gösterilemedi"
            gosterilen > 0 -> "Görev hatırlatma: $gosterilen gönderildi"
            else -> null
        }
    }

    private fun bildirimKimligi(bildirim: GorevBildirimi): Int = when (bildirim.tur) {
        GorevBildirimTuru.GUN_OZETI -> "gorev|ozet".hashCode()
        GorevBildirimTuru.SON_TARIH -> "gorev|st|${bildirim.gorevId.orEmpty()}".hashCode()
    }

    private fun goster(context: Context, bildirim: GorevBildirimi): Boolean {
        if (!Bildirimci.izinVarMi(context)) return false
        val yonetici = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        AkilliBildirimler.kanalOlustur(yonetici)

        val kimlik = bildirimKimligi(bildirim)
        val ac = PendingIntent.getActivity(
            context,
            kimlik,
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val n = Notification.Builder(context, AkilliBildirimler.KANAL)
            .setSmallIcon(R.drawable.ic_launcher)
            .setContentTitle(bildirim.baslik)
            .setContentText(bildirim.metin)
            .setStyle(Notification.BigTextStyle().bigText(bildirim.metin))
            .setContentIntent(ac)
            .setAutoCancel(true)
            .build()
        return try {
            yonetici.notify(kimlik, n)
            true
        } catch (e: SecurityException) {
            false
        }
    }
}
