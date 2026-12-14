package app.checkpaper.android

import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.util.TypedValue
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/**
 * Health Connect izin penceresindeki "gizlilik politikası" bağlantısının açtığı ekran
 * (`ACTION_SHOW_PERMISSIONS_RATIONALE` ve Android 14+ `VIEW_PERMISSION_USAGE`).
 */
class IzinGerekceActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val kok = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val bosluk = (20 * resources.displayMetrics.density).toInt()
            setPadding(bosluk, bosluk * 2, bosluk, bosluk)
        }
        kok.addView(
            TextView(this).apply {
                text = "Sağlık verisi nasıl kullanılır?"
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
                setTextColor(Color.parseColor("#0F172A"))
            },
        )
        kok.addView(
            TextView(this).apply {
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
                setTextColor(Color.parseColor("#334155"))
                setPadding(0, 24, 0, 24)
                text = "Checkpaper yalnızca günlük toplam adım sayısını ve günlük toplam uyku süresini " +
                    "okur. Başka hiçbir sağlık verisi, kayıt ayrıntısı ya da kaynak uygulama bilgisi okunmaz.\n\n" +
                    "Bu iki sayı, yalnızca senin kendi Supabase projene, eşleştirdiğin cihaz anahtarıyla " +
                    "gönderilir ve hedeflerinin (adım, uyku) otomatik işaretlenmesinde kullanılır. " +
                    "Üçüncü kişilerle paylaşılmaz, reklam ya da analiz için kullanılmaz.\n\n" +
                    "Okuma varsayılan olarak kapalıdır; ana ekrandaki “Sağlık verisi gönder” anahtarını " +
                    "açtığında başlar, kapattığında durur. İzni istediğin zaman Health Connect ayarlarından " +
                    "geri alabilirsin."
            },
        )
        kok.addView(
            Button(this).apply {
                text = "Kapat"
                isAllCaps = false
                setOnClickListener { finish() }
            },
        )
        setContentView(ScrollView(this).apply { addView(kok) })
    }
}
