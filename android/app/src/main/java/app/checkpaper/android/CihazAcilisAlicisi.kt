package app.checkpaper.android

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Cihaz açılınca periyodik eşitlemeyi (eşleşmişse) yeniden planlar. Kalıcı bildirim / servis kullanılmaz. */
class CihazAcilisAlicisi : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action != Intent.ACTION_BOOT_COMPLETED) return
        if (Depo(context).eslesmisMi()) EsitlemeYonetici.planla(context)
    }
}
