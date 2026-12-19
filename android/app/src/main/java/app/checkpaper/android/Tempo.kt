package app.checkpaper.android

import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min

/** `core/tempo.ts` sonucu: `beklenenOran` yalnızca `en_az` hedefte dolu (0..1). */
data class TempoSonucu(val durum: TempoDurumu, val beklenenOran: Double?)

/** "Şimdi" satırı: `on` + vurgulu `vurgu` + `son` (`apps/wallpaper/src/gorunum.ts` `odakSec`). */
data class Odak(val ton: String, val on: String, val vurgu: String, val son: String)

/**
 * Günlük kartlar için "yolunda mısın" hesabı ve "şimdi" cümlesi. `packages/core/src/tempo.ts` ve
 * `apps/wallpaper/src/gorunum.ts` ile aynı kurallar ve eşikler (telefon ekranı ve akıllı bildirimler).
 */
object Tempo {
    const val TOLERANS = 0.1
    const val YETISME_CARPANI = 2.0
    const val EN_COK_UYARI_ORANI = 0.8

    /** Uyanık pencerenin geçen oranı (0..1). Pencere bilinmiyorsa 0. */
    fun gunIlerlemesi(ozet: WidgetOzeti, simdiMs: Long): Double {
        val bas = ozet.uyanikBasMs
        val bit = ozet.uyanikBitMs
        if (bas <= 0L || bit <= bas) return 0.0
        return min(1.0, max(0.0, (simdiMs - bas).toDouble() / (bit - bas)))
    }

    fun hesapla(kart: WidgetKarti, gecen: Double): TempoSonucu {
        val deger = kart.deger ?: 0.0
        val tam = kart.tamEsik
        if (kart.yon == "en_cok") {
            val durum = when {
                deger > tam -> TempoDurumu.YETISMEZ
                tam > 0 && deger >= tam * EN_COK_UYARI_ORANI -> TempoDurumu.GERIDE
                else -> TempoDurumu.YOLUNDA
            }
            return TempoSonucu(durum, null)
        }
        if (tam <= 0 || deger >= tam) return TempoSonucu(TempoDurumu.YOLUNDA, gecen)
        if (deger >= tam * gecen - tam * TOLERANS) return TempoSonucu(TempoDurumu.YOLUNDA, gecen)
        val kalan = 1 - gecen
        if (kalan <= 0) {
            return TempoSonucu(if (kart.sonuc == "bronz") TempoDurumu.GERIDE else TempoDurumu.YETISMEZ, gecen)
        }
        val gereken = (1 - deger / tam) / kalan
        return TempoSonucu(if (gereken > YETISME_CARPANI) TempoDurumu.YETISMEZ else TempoDurumu.GERIDE, gecen)
    }

    fun etiket(durum: TempoDurumu, yon: String): String =
        if (yon == "en_cok") {
            when (durum) {
                TempoDurumu.YOLUNDA -> "Güvende"
                TempoDurumu.GERIDE -> "Limite yakın"
                TempoDurumu.YETISMEZ -> "Limit aşıldı"
            }
        } else {
            when (durum) {
                TempoDurumu.YOLUNDA -> "Yolunda"
                TempoDurumu.GERIDE -> "Geride"
                TempoDurumu.YETISMEZ -> "Yetişmez"
            }
        }

    /** Tamamlandı mı: `en_az` tam, ya da `en_cok` ise günü bitmeden kesinleşmez (sonuç `tam` olsa da). */
    fun tamamMi(kart: WidgetKarti): Boolean = kart.yon == "en_az" && kart.sonuc == "tam"

    /** "45 dk", "1 sa 05 dk", "7.340 adım". */
    fun miktar(n: Double, birim: String): String {
        val tam = max(0.0, ceil(n - 1e-9)).toLong()
        if (birim == "dk") {
            if (tam < 60) return "$tam dk"
            val sa = tam / 60
            val dk = tam % 60
            return if (dk == 0L) "$sa sa" else "$sa sa ${dk.toString().padStart(2, '0')} dk"
        }
        val sayi = OzetHesabi.sayi(tam.toDouble())
        return if (birim.isEmpty()) sayi else "$sayi $birim"
    }

    private fun oncelik(d: TempoDurumu) = when (d) {
        TempoDurumu.YETISMEZ -> 0
        TempoDurumu.GERIDE -> 1
        TempoDurumu.YOLUNDA -> 2
    }

    /** En acil hedefi tek cümleye çevirir; kart yoksa `null`. */
    fun odak(ozet: WidgetOzeti, simdiMs: Long): Odak? {
        if (ozet.kartlar.isEmpty()) return null
        val gecen = gunIlerlemesi(ozet, simdiMs)
        val acik = ozet.kartlar.filter { !tamamMi(it) }.map { it to hesapla(it, gecen) }
        if (acik.isEmpty()) return Odak("tamam", "", "Bugünün tüm hedefleri tamam.", " Zincir uzuyor.")

        val (kart, tempo) = acik.sortedBy { oncelik(it.second.durum) }.first()
        val deger = kart.deger ?: 0.0
        if (kart.yon == "en_cok") {
            if (tempo.durum == TempoDurumu.YETISMEZ) {
                return Odak("yetismez", "${kart.baslik}: ", "limit ${miktar(deger - kart.tamEsik, kart.birim)} aşıldı", ". Bugün daha fazla açma.")
            }
            if (tempo.durum == TempoDurumu.GERIDE) {
                return Odak("geride", "${kart.baslik}: ", "limite ${miktar(kart.tamEsik - deger, kart.birim)} kaldı", ". Dikkat.")
            }
        } else if (tempo.durum != TempoDurumu.YOLUNDA && tempo.beklenenOran != null) {
            val fark = tempo.beklenenOran * kart.tamEsik - deger
            if (fark > 0) {
                val ton = if (tempo.durum == TempoDurumu.YETISMEZ) "yetismez" else "geride"
                return Odak(
                    ton,
                    "${kart.baslik}: ",
                    "${miktar(fark, kart.birim)} geridesin",
                    ". Tam halka için ${miktar(kart.tamEsik - deger, kart.birim)} kaldı.",
                )
            }
        }
        val siradaki = acik.map { it.first }.firstOrNull { it.yon == "en_az" }
            ?: return Odak("yolunda", "", "Her şey yolunda.", " Limitlerin içindesin.")
        return Odak(
            "yolunda",
            "",
            "Her şey yolunda.",
            " Sırada ${siradaki.baslik}: ${miktar(siradaki.tamEsik - (siradaki.deger ?: 0.0), siradaki.birim)} kaldı.",
        )
    }
}
