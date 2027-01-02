package app.checkpaper.android

import android.content.Context

/** Eşleştirme bilgisi ve eşitleme durumu. Anahtar şifreli, geri kalanı açık saklanır (sır değildir). */
class Depo(context: Context) :
    DurumDeposu,
    SaglikDurumDeposu,
    UyariDurumDeposu,
    UyariGecmisi,
    WidgetDeposu,
    IsaretKuyrukDeposu,
    GorevHatirlatmaGecmisi {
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

    override var sonrakiTaramaMs: Long
        get() = tercihler.getLong(SONRAKI_TARAMA, 0L)
        set(deger) = tercihler.edit().putLong(SONRAKI_TARAMA, deger).apply()

    // ---- M5b: sağlık verisi (varsayılan kapalı; her cihazda elle açılır, tablet için kapalı kalır)

    override var saglikGonder: Boolean
        get() = tercihler.getBoolean(SAGLIK_GONDER, false)
        set(deger) = tercihler.edit().putBoolean(SAGLIK_GONDER, deger).apply()

    override var saglikSonBasariliMs: Long
        get() = tercihler.getLong(SAGLIK_SON_BASARILI, 0L)
        set(deger) = tercihler.edit().putLong(SAGLIK_SON_BASARILI, deger).apply()

    var saglikDurumu: String?
        get() = tercihler.getString(SAGLIK_DURUMU, null)
        set(deger) = tercihler.edit().putString(SAGLIK_DURUMU, deger).apply()

    // ---- M5b: limit bildirimleri

    var bildirimDurumu: String?
        get() = tercihler.getString(BILDIRIM_DURUMU, null)
        set(deger) = tercihler.edit().putString(BILDIRIM_DURUMU, deger).apply()

    /** Bildirim izni en az bir kez istendi mi (kalıcı red sonrası Ayarlar'a yönlendirmek için). */
    var bildirimIstendi: Boolean
        get() = tercihler.getBoolean(BILDIRIM_ISTENDI, false)
        set(deger) = tercihler.edit().putBoolean(BILDIRIM_ISTENDI, deger).apply()

    override var sonHedefCekmeMs: Long
        get() = tercihler.getLong(SON_HEDEF_CEKME, 0L)
        set(deger) = tercihler.edit().putLong(SON_HEDEF_CEKME, deger).apply()

    override var hedefAdayiVar: Boolean
        get() = tercihler.getBoolean(HEDEF_ADAYI_VAR, true)
        set(deger) = tercihler.edit().putBoolean(HEDEF_ADAYI_VAR, deger).apply()

    // ---- M6: ana ekran widget'ı (hesaplanmış özet yalnızca cihazda önbellek olarak durur)

    /** Son başarılı hesabın JSON'u (`WidgetOzeti.jsonMetni`); eşleştirme kalkınca silinir. */
    override var widgetOzeti: String?
        get() = tercihler.getString(WIDGET_OZETI, null)
        set(deger) = tercihler.edit().putString(WIDGET_OZETI, deger).apply()

    /** Widget'ta gösterilen kısa durum notu (hata / "güncelleniyor"); başarıda `null`. */
    override var widgetDurumu: String?
        get() = tercihler.getString(WIDGET_DURUMU, null)
        set(deger) = tercihler.edit().putString(WIDGET_DURUMU, deger).apply()

    // ---- M7: çevrimdışı manuel işaret kuyruğu (eşleştirme değişince / kalkınca silinir)

    /** Ağ yokken ya da geçici hatada bekletilen manuel işaretlerin JSON dizisi. */
    override var bekleyenIsaretlerJson: String?
        get() = tercihler.getString(BEKLEYEN_ISARETLER, null)
        set(deger) = tercihler.edit().putString(BEKLEYEN_ISARETLER, deger).apply()

    // ---- Görünüm ve akıllı bildirimler (cihaza özel tercihler; eşleştirme değişince korunur)

    /** Ana ekran ve widget teması (`Tema.kimlik`). */
    var tema: Tema
        get() = Tema.coz(tercihler.getString(TEMA, null))
        set(deger) = tercihler.edit().putString(TEMA, deger.kimlik).putBoolean(SEHIR_TANITILDI, true).apply()

    /** Gece Şehri'ni güncellemeden sonra bir kez açar; eski temalar ayarlardan yine seçilebilir. */
    fun sehirTemasiniTanit() {
        if (!tercihler.getBoolean(SEHIR_TANITILDI, false)) tema = Tema.SEHIR
    }

    /** Akşam "geridesin" hatırlatması ve gün sonu özeti; varsayılan açık (bildirim izni yine gerekir). */
    var akilliBildirim: Boolean
        get() = tercihler.getBoolean(AKILLI_BILDIRIM, true)
        set(deger) = tercihler.edit().putBoolean(AKILLI_BILDIRIM, deger).apply()

    /** Görev hatırlatmaları (sabah özeti ve son tarih uyarıları); varsayılan açık. */
    var gorevHatirlatma: Boolean
        get() = tercihler.getBoolean(GOREV_HATIRLATMA, true)
        set(deger) = tercihler.edit().putBoolean(GOREV_HATIRLATMA, deger).apply()

    /** Web paneli adresi (`https://…pages.dev`); eşleştirme değişince korunur. */
    var panelAdresi: String?
        get() = tercihler.getString(PANEL_ADRESI, null)
        set(deger) = tercihler.edit().putString(PANEL_ADRESI, deger).apply()

    /** Akıllı bildirimlerin gönderildiği son gün, tür başına (`hatirlatma` / `ozet`), ör. `2026-12-17`. */
    fun akilliSonGun(tur: String): String? = tercihler.getString(AKILLI_SON + tur, null)

    fun akilliSonGunYaz(tur: String, gun: String) =
        tercihler.edit().putString(AKILLI_SON + tur, gun).apply()

    override fun gonderildiMi(anahtar: String): Boolean =
        (tercihler.getStringSet(UYARI_GONDERILEN, null) ?: emptySet()).contains(anahtar)

    override fun isaretle(anahtarlar: Collection<String>) {
        if (anahtarlar.isEmpty()) return
        val yeni = HashSet(tercihler.getStringSet(UYARI_GONDERILEN, null) ?: emptySet())
        yeni.addAll(anahtarlar)
        tercihler.edit().putStringSet(UYARI_GONDERILEN, yeni).apply()
    }

    override fun gunuDegistir(gun: String) {
        val mevcut = tercihler.getStringSet(UYARI_GONDERILEN, null) ?: return
        val bugunku = mevcut.filterTo(HashSet()) { it.startsWith("$gun|") }
        if (bugunku.size != mevcut.size) {
            tercihler.edit().putStringSet(UYARI_GONDERILEN, bugunku).apply()
        }
    }

    override fun gorevBildirildiMi(anahtar: String): Boolean =
        (tercihler.getStringSet(GOREV_GONDERILEN, null) ?: emptySet()).contains(anahtar)

    override fun gorevBildirildiIsaretle(anahtarlar: Collection<String>) {
        if (anahtarlar.isEmpty()) return
        val yeni = HashSet(tercihler.getStringSet(GOREV_GONDERILEN, null) ?: emptySet())
        yeni.addAll(anahtarlar)
        tercihler.edit().putStringSet(GOREV_GONDERILEN, yeni).apply()
    }

    override fun gorevGecmisiniTemizle(bugun: String, simdiMs: Long) {
        val mevcut = tercihler.getStringSet(GOREV_GONDERILEN, null) ?: return
        val gecerli = mevcut.filterTo(HashSet()) { GorevHatirlatmaKarari.kayitGecerliMi(it, bugun, simdiMs) }
        if (gecerli.size != mevcut.size) {
            tercihler.edit().putStringSet(GOREV_GONDERILEN, gecerli).apply()
        }
    }

    fun eslesmisMi(): Boolean = sunucuAdresi != null && anahtar != null

    fun eslestir(adres: String, yeniAnahtar: String) {
        eslesmeDurumunuSifirla()
        tercihler.edit()
            .putString(SUNUCU, adres)
            .putString(ANAHTAR, sifreleyici.sifrele(yeniAnahtar))
            .remove(SAGLIK_DURUMU)
            .remove(BILDIRIM_DURUMU)
            .remove(UYARI_GONDERILEN)
            .remove(GOREV_GONDERILEN)
            .remove(WIDGET_OZETI)
            .remove(WIDGET_DURUMU)
            .remove(BEKLEYEN_ISARETLER)
            .putLong(SON_HEDEF_CEKME, 0L)
            .apply()
    }

    fun eslesmeyiKaldir() {
        val tema = tercihler.getString(TEMA, null)
        val akilli = tercihler.getBoolean(AKILLI_BILDIRIM, true)
        val gorevHatirlatma = tercihler.getBoolean(GOREV_HATIRLATMA, true)
        val panel = tercihler.getString(PANEL_ADRESI, null)
        tercihler.edit()
            .clear()
            .putString(TEMA, tema)
            .putBoolean(SEHIR_TANITILDI, true)
            .putBoolean(AKILLI_BILDIRIM, akilli)
            .putBoolean(GOREV_HATIRLATMA, gorevHatirlatma)
            .putString(PANEL_ADRESI, panel)
            .apply()
    }

    private companion object {
        const val DOSYA = "checkpaper"
        const val SUNUCU = "sunucu_adresi"
        const val ANAHTAR = "cihaz_anahtari_sifreli"
        const val SON_BASARILI = "son_basarili_ms"
        const val SON_DENEME = "son_deneme_ms"
        const val SON_HATA = "son_hata"
        const val SONRAKI_TARAMA = "sonraki_tarama_ms"
        const val SAGLIK_GONDER = "saglik_gonder"
        const val SAGLIK_SON_BASARILI = "saglik_son_basarili_ms"
        const val SAGLIK_DURUMU = "saglik_durumu"
        const val BILDIRIM_DURUMU = "bildirim_durumu"
        const val BILDIRIM_ISTENDI = "bildirim_istendi"
        const val SON_HEDEF_CEKME = "son_hedef_cekme_ms"
        const val HEDEF_ADAYI_VAR = "hedef_adayi_var"
        const val UYARI_GONDERILEN = "uyari_gonderilen"
        const val WIDGET_OZETI = "widget_ozeti"
        const val WIDGET_DURUMU = "widget_durumu"
        const val BEKLEYEN_ISARETLER = "bekleyen_isaretler"
        const val TEMA = "tema"
        const val SEHIR_TANITILDI = "sehir_temasi_tanitildi"
        const val AKILLI_BILDIRIM = "akilli_bildirim"
        const val AKILLI_SON = "akilli_son_"
        const val GOREV_HATIRLATMA = "gorev_hatirlatma"
        const val GOREV_GONDERILEN = "gorev_gonderilen"
        const val PANEL_ADRESI = "panel_adresi"
    }
}
