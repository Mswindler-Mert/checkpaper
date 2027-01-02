package app.checkpaper.android

/** Ayarlar ekranının tepesinde, çözüm düğmesiyle gösterilen sorun. */
enum class AyarSorunu(val metin: String, val cozum: String) {
    BAGLANTI("Telefon panele bağlı değil", "Bağla"),
    KULLANIM_IZNI("Uygulama süresi ölçülemiyor, izin kapalı", "İzni aç"),
    SAGLIK_YOK("Adım ve uyku okunamıyor, Health Connect yok ya da eski", "Aç"),
    SAGLIK_IZNI("Adım ve uyku okunamıyor, izin yok", "İzin ver"),
    BILDIRIM_IZNI("Hatırlatmalar gelmiyor, bildirim izni yok", "İzin ver"),
    GONDERIM("Son gönderim olmadı", "Yeniden dene"),
}

data class AyarDurumu(
    val eslesmis: Boolean,
    val kullanimIzni: Boolean,
    val saglikAcik: Boolean,
    /** Health Connect arka planda sorulur; cevap gelene kadar `null`, o sırada sorun sayılmaz. */
    val saglikKullanilabilir: Boolean?,
    val saglikIzni: Boolean,
    val hatirlatmaAcik: Boolean,
    val bildirimIzni: Boolean,
    val sonHata: String?,
)

object AyarSorunlari {
    fun bul(d: AyarDurumu): List<AyarSorunu> = buildList {
        if (!d.eslesmis) add(AyarSorunu.BAGLANTI)
        if (!d.kullanimIzni) add(AyarSorunu.KULLANIM_IZNI)
        if (d.saglikAcik && d.saglikKullanilabilir == false) add(AyarSorunu.SAGLIK_YOK)
        if (d.saglikAcik && d.saglikKullanilabilir == true && !d.saglikIzni) add(AyarSorunu.SAGLIK_IZNI)
        if (d.hatirlatmaAcik && !d.bildirimIzni) add(AyarSorunu.BILDIRIM_IZNI)
        // Bağlı değilken eski hata yanıltır; önce bağlantı kurulmalı.
        if (d.eslesmis && !d.sonHata.isNullOrEmpty()) add(AyarSorunu.GONDERIM)
    }

    fun baslik(adet: Int): String = if (adet == 0) "Sorun yok" else "$adet sorun var"
}
