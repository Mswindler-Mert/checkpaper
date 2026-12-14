package app.checkpaper.android

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build

/** Limit uyarı bildirimleri: kanal, izin durumu ve gösterim. Kalıcı bildirim / servis yoktur. */
object Bildirimci : UyariGosterici {
    const val KANAL = "limit_uyarilari"

    @Volatile
    private var baglam: Context? = null

    /** `UyariGosterici` olarak kullanılmadan önce uygulama bağlamı verilir. */
    fun hazirla(context: Context): Bildirimci {
        baglam = context.applicationContext
        return this
    }

    fun izinVarMi(context: Context): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return false
        }
        val yonetici = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        return yonetici.areNotificationsEnabled()
    }

    private fun kanalOlustur(yonetici: NotificationManager) {
        if (yonetici.getNotificationChannel(KANAL) != null) return
        yonetici.createNotificationChannel(
            NotificationChannel(KANAL, "Limit uyarıları", NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "Sosyal medya gibi üst sınırlı hedefler %80'e ulaştığında ve aşıldığında"
            },
        )
    }

    override fun goster(uyari: Uyari): Boolean {
        val context = baglam ?: return false
        if (!izinVarMi(context)) return false
        val yonetici = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        kanalOlustur(yonetici)

        val ac = PendingIntent.getActivity(
            context,
            0,
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val bildirim = Notification.Builder(context, KANAL)
            .setSmallIcon(R.drawable.ic_launcher)
            .setContentTitle(uyari.baslik)
            .setContentText(UyariMetni.olustur(uyari))
            .setContentIntent(ac)
            .setAutoCancel(true)
            .build()
        yonetici.notify("${uyari.hedefId}|${uyari.esik.kod}".hashCode(), bildirim)
        return true
    }
}
