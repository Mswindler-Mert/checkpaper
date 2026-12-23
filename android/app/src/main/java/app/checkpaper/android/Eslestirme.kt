package app.checkpaper.android

import java.net.URI
import java.net.URISyntaxException

/** Cihaz anahtarı ve sunucu adresi doğrulaması (saf Kotlin, birim testli). */
object Eslestirme {
    private val ANAHTAR_DESENI = Regex("^ck_[0-9a-f]{8}_[0-9a-f]{64}$")
    private const val FONKSIYON_YOLU = "/functions/v1/cihaz"
    private const val ARKAPLAN_YOLU = "/functions/v1/arkaplan"

    /** Panelin "Cihazlar" sayfasında üretilen anahtar biçimi: `ck_<8 hex>_<64 hex>`. */
    fun anahtarGecerliMi(anahtar: String): Boolean = ANAHTAR_DESENI.matches(anahtar)

    /** Anahtarın yalnızca ilk 11 karakteri (`ck_xxxxxxxx`) ekranda ve günlükte gösterilir. */
    fun anahtarOnegi(anahtar: String): String = anahtar.take(11)

    /**
     * Kullanıcının yapıştırdığı Supabase proje adresini (`https://abc.supabase.co`) ya da doğrudan
     * `.../functions/v1/cihaz` adresini uç adresine çevirir. Yalnızca `https`, kimlik bilgisi, sorgu ve
     * parça içermeyen adresler kabul edilir; geçersizse `null`.
     */
    fun sunucuAdresiniNormallestir(girdi: String): String? {
        val temiz = girdi.trim().trimEnd('/')
        if (temiz.isEmpty()) return null
        val uri = try {
            URI(temiz)
        } catch (e: URISyntaxException) {
            return null
        }
        if (uri.scheme != "https") return null
        val host: String = uri.host ?: return null
        if (host.isEmpty() || uri.userInfo != null || uri.rawQuery != null || uri.rawFragment != null) {
            return null
        }
        val yol: String = uri.rawPath ?: ""
        return when (yol) {
            "" -> temiz + FONKSIYON_YOLU
            FONKSIYON_YOLU -> temiz
            else -> null
        }
    }

    /** Eşleşmiş `.../functions/v1/cihaz` adresinden salt okunur `.../functions/v1/arkaplan` adresini türetir. */
    fun arkaplanAdresi(cihazAdresi: String): String =
        cihazAdresi.removeSuffix(FONKSIYON_YOLU) + ARKAPLAN_YOLU

    /**
     * Web paneli adresini (`https://ornek.pages.dev` veya şemasız `ornek.pages.dev`) doğrular ve
     * normalleştirir. Yalnızca `https`, host'lu, kimlik bilgisi, sorgu ve parça içermeyen adresler
     * kabul edilir; varsa yol korunur, sondaki `/` atılır; geçersizse `null`.
     */
    fun panelAdresiniNormallestir(girdi: String): String? {
        val kirpilmis = girdi.trim()
        if (kirpilmis.isEmpty()) return null
        val semali = if (kirpilmis.contains("://")) kirpilmis else "https://$kirpilmis"
        val temiz = semali.trimEnd('/')
        val uri = try {
            URI(temiz)
        } catch (e: URISyntaxException) {
            return null
        }
        if (uri.scheme?.lowercase() != "https") return null
        val host: String = uri.host ?: return null
        if (host.isEmpty() || uri.userInfo != null || uri.rawQuery != null || uri.rawFragment != null) {
            return null
        }
        return temiz
    }
}
