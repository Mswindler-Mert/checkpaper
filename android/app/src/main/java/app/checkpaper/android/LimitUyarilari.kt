package app.checkpaper.android

import java.io.IOException
import java.time.LocalTime
import java.time.ZoneId
import kotlin.math.ceil
import kotlin.math.floor
import org.json.JSONException
import org.json.JSONObject

enum class UyariEsigi(val kod: String) { YUZDE80("80"), ASIM("asim") }

data class Uyari(
    val hedefId: String,
    val baslik: String,
    val esik: UyariEsigi,
    val degerDk: Double,
    val limitDk: Double,
)

/** Bildirim metni (Android bağımsız, birim testli). */
object UyariMetni {
    fun olustur(uyari: Uyari): String {
        val limit = floor(uyari.limitDk).toInt()
        return when (uyari.esik) {
            UyariEsigi.YUZDE80 -> "Limitin %80'ine ulaştın: ${floor(uyari.degerDk).toInt()} / $limit dk"
            // Aşımı yukarı yuvarla: 60,4 dk "60 / 60" görünüp aşım olmadığı izlenimini vermesin.
            UyariEsigi.ASIM -> "Limiti aştın: ${ceil(uyari.degerDk).toInt()} / $limit dk"
        }
    }
}

/** Gün + hedef + eşik başına tek bildirim için yerel kayıt (yalnızca bugünün anahtarları tutulur). */
interface UyariGecmisi {
    fun gonderildiMi(anahtar: String): Boolean
    fun isaretle(anahtarlar: Collection<String>)

    /** Bugünden eski anahtarları siler (`gun` = `YYYY-MM-DD`). */
    fun gunuDegistir(gun: String)
}

/** Hangi ölçüm için hangi uyarının gösterileceğine karar verir (saf mantık). */
object UyariKarari {
    class Sonuc(val gosterilecek: List<Uyari>, val isaretlenecek: Set<String>)

    fun anahtar(gun: String, hedefId: String, esik: UyariEsigi) = "$gun|$hedefId|${esik.kod}"

    /**
     * Her hedef için ulaşılan ama henüz bildirilmemiş eşiklerin en yükseğini seçer; ulaşılan tüm yeni
     * eşikler gönderilmiş sayılır. Böylece değer %80'i atlayıp doğrudan aşıma çıkarsa tek bildirim gelir.
     */
    fun karar(olcumler: List<HedefOlcumu>, gun: String, gecmis: UyariGecmisi): Sonuc {
        val gosterilecek = ArrayList<Uyari>()
        val isaretlenecek = LinkedHashSet<String>()
        for (o in olcumler) {
            val ulasilan = ArrayList<UyariEsigi>()
            when (o.durum) {
                TempoDurumu.YETISMEZ -> {
                    if (o.limitDk > 0) ulasilan.add(UyariEsigi.YUZDE80)
                    ulasilan.add(UyariEsigi.ASIM)
                }
                TempoDurumu.GERIDE -> ulasilan.add(UyariEsigi.YUZDE80)
                TempoDurumu.YOLUNDA -> Unit
            }
            val yeni = ulasilan.filter { !gecmis.gonderildiMi(anahtar(gun, o.hedefId, it)) }
            if (yeni.isEmpty()) continue
            val enYuksek = yeni.last()
            gosterilecek.add(Uyari(o.hedefId, o.baslik, enYuksek, o.degerDk, o.limitDk))
            for (e in yeni) isaretlenecek.add(anahtar(gun, o.hedefId, e))
        }
        return Sonuc(gosterilecek, isaretlenecek)
    }
}

interface HedefKaynagi {
    @Throws(IOException::class)
    fun cek(adres: String, anahtar: String): SunucuYaniti
}

/** Uyarıyı gösterir; gösterilemediyse (izin yok vb.) `false` döner ve eşik gönderilmiş sayılmaz. */
fun interface UyariGosterici {
    fun goster(uyari: Uyari): Boolean
}

/** Bildirim durum notları için sade depo (ana ekranda gösterilir). */
interface UyariDurumDeposu {
    var sonHedefCekmeMs: Long
    var hedefAdayiVar: Boolean
}

/**
 * `arkaplan` ucundan güncel hedef durumunu çeker ve `en_cok` hedefler %80'e / aşıma ulaştığında bildirir.
 * Hiçbir koşulda istisna fırlatmaz; sonuç kısa bir durum notudur. Kullanım eşitlemesinden bağımsızdır.
 */
class LimitUyarilari(
    private val kaynak: HedefKaynagi,
    private val gecmis: UyariGecmisi,
    private val durum: UyariDurumDeposu,
    private val gosterici: UyariGosterici,
) {
    fun calistir(cihazAdresi: String, anahtar: String, simdiMs: Long, zorla: Boolean = false): String {
        // Hiç `en_cok` oturum hedefi yoksa her 15 dakikada bir büyük yanıtı çekmeyiz: saatte en çok bir kez bakılır.
        if (!zorla && !durum.hedefAdayiVar && durum.sonHedefCekmeMs > 0 &&
            simdiMs - durum.sonHedefCekmeMs < BOS_ARALIK_MS
        ) {
            return "Sınırlı hedef yok (saatte bir kontrol edilir)"
        }

        val yanit = try {
            kaynak.cek(Eslestirme.arkaplanAdresi(cihazAdresi), anahtar)
        } catch (e: IOException) {
            return "Hedefler alınamadı: ağ hatası"
        }
        if (yanit.kod !in 200..299) {
            return "Hedefler alınamadı: " + Payload.hataOzeti(yanit.kod, yanit.govde)
        }

        val veri = try {
            JSONObject(yanit.govde).optJSONObject("veri") ?: return "Hedefler alınamadı: beklenmeyen yanıt"
        } catch (e: JSONException) {
            return "Hedefler alınamadı: beklenmeyen yanıt"
        }
        durum.sonHedefCekmeMs = simdiMs

        val olcumler = try {
            UyariHesabi.olc(veri, simdiMs)
        } catch (e: RuntimeException) {
            return "Hedefler hesaplanamadı: ${e.javaClass.simpleName}"
        }
        durum.hedefAdayiVar = olcumler.isNotEmpty()

        val gun = mantiksalBugun(veri, simdiMs)
        gecmis.gunuDegistir(gun)
        val karar = UyariKarari.karar(olcumler, gun, gecmis)

        val gosterilenler = HashSet<String>()
        var gosterilemedi = false
        for (uyari in karar.gosterilecek) {
            if (gosterici.goster(uyari)) {
                for (e in UyariEsigi.entries) {
                    val k = UyariKarari.anahtar(gun, uyari.hedefId, e)
                    if (k in karar.isaretlenecek) gosterilenler.add(k)
                }
            } else {
                gosterilemedi = true
            }
        }
        gecmis.isaretle(gosterilenler)

        return when {
            gosterilemedi -> "Bildirim gösterilemedi (izin kapalı olabilir)"
            karar.gosterilecek.isNotEmpty() -> "${karar.gosterilecek.size} uyarı gösterildi"
            olcumler.isEmpty() -> "Bugün için sınırlı hedef yok"
            else -> "${olcumler.size} hedef izleniyor, yeni uyarı yok"
        }
    }

    private fun mantiksalBugun(veri: JSONObject, simdiMs: Long): String {
        val ayarlar = veri.optJSONObject("ayarlar")
        val zone = ZoneId.of(ayarlar?.optString("saat_dilimi").takeUnless { it.isNullOrEmpty() } ?: "Europe/Istanbul")
        val gunBas = LocalTime.parse(
            ayarlar?.optString("gun_baslangici").takeUnless { it.isNullOrEmpty() } ?: "04:00",
        )
        return UyariHesabi.mantiksalGun(simdiMs, zone, gunBas).toString()
    }

    companion object {
        const val BOS_ARALIK_MS = 60L * 60 * 1000
    }
}
