package app.checkpaper.android

import java.security.MessageDigest
import java.time.Instant
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/** `cihaz` Edge Function'ının istek gövdesi ve hata özeti (sözleşme: supabase/functions/cihaz/handler.ts). */
object Payload {
    const val SURUM = 1

    /** Sunucu bir istekte en fazla 200 oturum kabul eder; payı bırakmak için 100'lük parçalar gönderilir. */
    const val PARCA_BOYUTU = 100

    /**
     * Oturum kimliği: `sha256("<paket>|<başlangıç ms>")` onaltılık (64 karakter). Sunucu bu biçimi (UUID ya da
     * 32-64 hex) kabul eder; aynı oturum yeniden gönderilince aynı satır güncellenir (upsert).
     */
    fun oturumKimligi(oturum: Oturum): String {
        val ozet = MessageDigest.getInstance("SHA-256")
            .digest("${oturum.paket}|${oturum.baslangicMs}".toByteArray(Charsets.UTF_8))
        return ozet.joinToString("") { "%02x".format(it) }
    }

    fun zamanMetni(ms: Long): String = Instant.ofEpochMilli(ms).toString()

    fun oturumlarGovdesi(oturumlar: List<Oturum>): String {
        val dizi = JSONArray()
        for (oturum in oturumlar) {
            dizi.put(
                JSONObject()
                    .put("id", oturumKimligi(oturum))
                    .put("kategori", oturum.kategori)
                    .put("uygulama", oturum.paket)
                    .put("baslangic", zamanMetni(oturum.baslangicMs))
                    .put("bitis", zamanMetni(oturum.bitisMs)),
            )
        }
        return JSONObject().put("surum", SURUM).put("oturumlar", dizi).toString()
    }

    /** Sunucu yanıtından ekranda gösterilecek kısa hata özeti: `HTTP 400: ayrıntı`. */
    fun hataOzeti(kod: Int, govde: String): String {
        val ayrinti = try {
            val nesne = JSONObject(govde)
            nesne.optString("ayrinti").ifEmpty { nesne.optString("hata") }
        } catch (e: JSONException) {
            govde.trim()
        }
        val metin = if (ayrinti.isEmpty()) "HTTP $kod" else "HTTP $kod: $ayrinti"
        return metin.take(140)
    }
}
