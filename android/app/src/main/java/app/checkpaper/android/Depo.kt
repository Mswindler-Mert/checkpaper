package app.checkpaper.android

import android.content.Context

/** Eşleştirme bilgisi ve eşitleme durumu. Anahtar şifreli, geri kalanı açık saklanır (sır değildir). */
class Depo(context: Context) : DurumDeposu {
    private val tercihler =
        context.applicationContext.getSharedPreferences(DOSYA, Context.MODE_PRIVATE)
    private val sifreleyici = AnahtarSifreleyici()

    var sunucuAdresi: String?
        get() = tercihler.getString(SUNUCU, null)
        set(deger) = tercihler.edit().putString(SUNUCU, deger).apply()

    /** Çözülemiyorsa `null` (eşleştirme düşmüş sayılır). */
    var anahtar: String?
        get() = tercihler.getString(ANAHTAR, null)?.let { sifreleyici.coz(it) }
        set(deger) = tercihler.edit()
            .putString(ANAHTAR, deger?.let { sifreleyici.sifrele(it) })
            .apply()

    override var sonBasariliMs: Long
        get() = tercihler.getLong(SON_BASARILI, 0L)
        set(deger) = tercihler.edit().putLong(SON_BASARILI, deger).apply()

    override var sonDenemeMs: Long
        get() = tercihler.getLong(SON_DENEME, 0L)
        set(deger) = tercihler.edit().putLong(SON_DENEME, deger).apply()

    override var sonHata: String?
        get() = tercihler.getString(SON_HATA, null)
        set(deger) = tercihler.edit().putString(SON_HATA, deger).apply()

    fun eslesmisMi(): Boolean = sunucuAdresi != null && anahtar != null

    fun eslestir(adres: String, yeniAnahtar: String) {
        tercihler.edit()
            .putString(SUNUCU, adres)
            .putString(ANAHTAR, sifreleyici.sifrele(yeniAnahtar))
            .putLong(SON_BASARILI, 0L)
            .putLong(SON_DENEME, 0L)
            .remove(SON_HATA)
            .apply()
    }

    fun eslesmeyiKaldir() {
        tercihler.edit().clear().apply()
    }

    private companion object {
        const val DOSYA = "checkpaper"
        const val SUNUCU = "sunucu_adresi"
        const val ANAHTAR = "cihaz_anahtari_sifreli"
        const val SON_BASARILI = "son_basarili_ms"
        const val SON_DENEME = "son_deneme_ms"
        const val SON_HATA = "son_hata"
    }
}
