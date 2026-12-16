package app.checkpaper.android

import android.content.Context

/**
 * Akşam "geridesin" hatırlatması ve gün sonu özeti. Önbellekteki özeti (`Depo.widgetOzeti`) okur,
 * ağa çıkmaz. Dönüş: ana ekrandaki kısa durum notu (yoksa `null`).
 */
object AkilliBildirimler {
    fun calistir(context: Context, simdiMs: Long): String? = null
}
