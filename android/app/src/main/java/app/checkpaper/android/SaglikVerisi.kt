package app.checkpaper.android

import java.io.IOException
import org.json.JSONArray
import org.json.JSONObject

/** Bir takvim gününün Health Connect toplamları (`tarih` = `YYYY-MM-DD`, cihazın yerel takvim günü). */
data class SaglikGunu(val tarih: String, val adim: Long?, val uykuDk: Long?)

sealed interface SaglikOkuma {
    data class Tamam(val gunler: List<SaglikGunu>) : SaglikOkuma

    /** Okunamadı ama bu bir hata değil (kurulu değil, izin yok vb.); `neden` ekranda gösterilir. */
    data class Atlandi(val neden: String) : SaglikOkuma
}

interface SaglikKaynagi {
    /**
     * Bugün dahil son `gunSayisi` günü okur. `arkaPlan` true ise çağrı arka plandan (WorkManager) yapılıyordur.
     * Gerçek uygulama `SecurityException` / `IllegalStateException` fırlatabilir; çağıran yakalar.
     */
    fun oku(gunSayisi: Int, simdiMs: Long, arkaPlan: Boolean): SaglikOkuma
}

interface SaglikDurumDeposu {
    var saglikGonder: Boolean
    var saglikSonBasariliMs: Long
}

/** `cihaz` ucunun `metrikler[]` gövdesi (sözleşme: supabase/functions/cihaz/handler.ts, RPC sınırları m5.sql). */
object SaglikPayload {
    const val ADIM_USTSINIR = 200_000L
    const val UYKU_USTSINIR_DK = 1_440L

    /** Gönderilecek satır yoksa `null`. Sıfır ve eksik değerler atlanır (sunucu zaten `greatest` uygular). */
    fun govde(gunler: List<SaglikGunu>): String? {
        val dizi = JSONArray()
        for (gun in gunler) {
            val adim = gun.adim
            if (adim != null && adim > 0) {
                dizi.put(satir(gun.tarih, "adim", minOf(adim, ADIM_USTSINIR)))
            }
            val uyku = gun.uykuDk
            if (uyku != null && uyku > 0) {
                dizi.put(satir(gun.tarih, "uyku_dk", minOf(uyku, UYKU_USTSINIR_DK)))
            }
        }
        if (dizi.length() == 0) return null
        return JSONObject().put("surum", Payload.SURUM).put("metrikler", dizi).toString()
    }

    private fun satir(tarih: String, metrik: String, deger: Long) =
        JSONObject().put("tarih", tarih).put("metrik", metrik).put("deger", deger)
}

/**
 * Health Connect'ten adım/uyku toplamlarını okuyup gönderir. UsageStats eşitlemesinden tamamen bağımsızdır:
 * hiçbir koşulda istisna fırlatmaz, sonuç kısa bir durum notudur (`null` = özellik kapalı).
 */
class SaglikEsitleyici(
    private val kaynak: SaglikKaynagi,
    private val istemci: EsitlemeIstemcisi,
    private val depo: SaglikDurumDeposu,
) {
    fun esitle(adres: String, anahtar: String, simdiMs: Long, arkaPlan: Boolean): String? {
        if (!depo.saglikGonder) return null

        val okuma = try {
            kaynak.oku(GUN_SAYISI, simdiMs, arkaPlan)
        } catch (e: SecurityException) {
            return "Health Connect izni reddedildi veya geri alındı"
        } catch (e: Exception) {
            return "Health Connect okunamadı: ${e.javaClass.simpleName}"
        }

        val gunler = when (okuma) {
            is SaglikOkuma.Atlandi -> return okuma.neden
            is SaglikOkuma.Tamam -> okuma.gunler
        }
        val govde = SaglikPayload.govde(gunler) ?: return "Gönderilecek adım/uyku verisi yok"

        return try {
            val yanit = istemci.gonder(adres, anahtar, govde)
            when {
                yanit.kod in 200..299 -> {
                    depo.saglikSonBasariliMs = simdiMs
                    "Gönderildi (${gunler.size} gün)"
                }
                yanit.kod == 403 -> "Bu cihaz anahtarının metrik yazma izni yok (panelde yeni cihaz oluştur)"
                else -> "Gönderilemedi: " + Payload.hataOzeti(yanit.kod, yanit.govde)
            }
        } catch (e: IOException) {
            "Gönderilemedi: ağ hatası"
        }
    }

    companion object {
        /** Bugün + önceki iki gün: gece yarısı sonrası gecikmeli kayıtlar ve geç eşitlenen veri kapsanır. */
        const val GUN_SAYISI = 3
    }
}
