package app.checkpaper.android

enum class OlayTuru { ON_PLANA, ARKA_PLANA, EKRAN_KAPANDI, CIHAZ_KAPANDI }

/** UsageStats olayının buluta gitmeyen, yalnızca hesap için gereken özeti. */
data class OlayKaydi(val paket: String, val sinif: String, val tur: OlayTuru, val zamanMs: Long)

/** Tek bir uygulamanın kesintisiz ön plan süresi. Kimliği (paket, başlangıç) çiftinden türetilir. */
data class Oturum(val paket: String, val kategori: String, val baslangicMs: Long, val bitisMs: Long)

/**
 * Ham UsageStats olaylarından uygulama oturumları üretir (saf fonksiyon):
 *  - Bir uygulamanın birden çok etkinliği (activity) aynı anda açık olabilir; oturum, ilk etkinlik öne
 *    geçince başlar, son etkinlik arka plana düşünce biter.
 *  - Ekran kapanınca ve cihaz kapanırken açık oturumlar o anda biter.
 *  - Hâlâ süren oturum `simdiMs`'te kapatılır; sonraki eşitlemede aynı kimlikle bitişi güncellenir.
 *  - Aynı uygulamanın [BIRLESTIRME_ARALIGI_MS] ya da daha kısa aralıklı oturumları birleştirilir
 *    (etkinlikler arası geçişler "yeni açılış" sayılmasın).
 *  - [EN_AZ_SURE_MS]'den kısa oturumlar atılır; tek oturum en fazla [EN_FAZLA_SURE_MS] sayılır
 *    (arka plana düşme olayı kaçırılırsa süre şişmesin).
 */
object OturumToplayici {
    const val EN_AZ_SURE_MS = 1_000L
    const val BIRLESTIRME_ARALIGI_MS = 5_000L
    const val EN_FAZLA_SURE_MS = 6L * 60 * 60 * 1000

    fun topla(olaylar: List<OlayKaydi>, simdiMs: Long): List<Oturum> =
        birlesikOturumlar(olaylar, simdiMs)
            .map { it.copy(bitisMs = minOf(it.bitisMs, it.baslangicMs + EN_FAZLA_SURE_MS)) }
            .filter { it.bitisMs - it.baslangicMs >= EN_AZ_SURE_MS }
            .sortedWith(compareBy({ it.baslangicMs }, { it.paket }))

    /**
     * [adayMs] ya da daha öncesi: sonraki tarama hiçbir oturumun ortasından başlamasın diye, adayı kapsayan
     * oturumun (hâlâ açık ya da kapanmış) başlangıcına çekilir. Tarama oturumun ortasından başlarsa öne geçme
     * olayı görünmez: oturum uzamaz, içindeki ekran değişimi de yeni kimlikli sahte bir açılış üretir.
     */
    fun bolmeyenBaslangic(olaylar: List<OlayKaydi>, simdiMs: Long, adayMs: Long): Long =
        // Geç başlayandan erkene: bir oturumun başına çekilen sınırı kapsayan daha eski oturum da yakalanır.
        birlesikOturumlar(olaylar, simdiMs)
            .sortedByDescending { it.baslangicMs }
            .fold(adayMs) { sinir, oturum ->
                if (sinir in oturum.baslangicMs..oturum.bitisMs) oturum.baslangicMs else sinir
            }

    /** Süre sınırı ve kısa oturum elemesi uygulanmamış, uygulama başına birleştirilmiş oturumlar. */
    private fun birlesikOturumlar(olaylar: List<OlayKaydi>, simdiMs: Long): List<Oturum> {
        val sirali = olaylar.sortedBy { it.zamanMs }
        val aktifSiniflar = HashMap<String, MutableSet<String>>()
        val baslangiclar = HashMap<String, Long>()
        val ham = ArrayList<Oturum>()

        fun kapat(paket: String, bitisMs: Long) {
            val baslangic = baslangiclar.remove(paket) ?: return
            aktifSiniflar.remove(paket)
            val kategori = Uygulamalar.kategori(paket) ?: return
            ham.add(Oturum(paket, kategori, baslangic, bitisMs))
        }

        for (olay in sirali) {
            when (olay.tur) {
                OlayTuru.ON_PLANA -> {
                    val siniflar = aktifSiniflar.getOrPut(olay.paket) { HashSet() }
                    if (siniflar.isEmpty()) baslangiclar[olay.paket] = olay.zamanMs
                    siniflar.add(olay.sinif)
                }

                OlayTuru.ARKA_PLANA -> {
                    // Pencerenin başından önce öne geçmiş etkinliğin arka plana düşme olayı (yetim) yok sayılır.
                    val siniflar = aktifSiniflar[olay.paket] ?: continue
                    siniflar.remove(olay.sinif)
                    if (siniflar.isEmpty()) kapat(olay.paket, olay.zamanMs)
                }

                OlayTuru.EKRAN_KAPANDI, OlayTuru.CIHAZ_KAPANDI -> {
                    for (paket in baslangiclar.keys.toList()) kapat(paket, olay.zamanMs)
                }
            }
        }

        for ((paket, baslangic) in baslangiclar.entries.toList()) {
            kapat(paket, maxOf(simdiMs, baslangic))
        }

        return birlestir(ham)
    }

    private fun birlestir(ham: List<Oturum>): List<Oturum> {
        val sonuc = ArrayList<Oturum>()
        for ((_, oturumlar) in ham.groupBy { it.paket }) {
            var mevcut: Oturum? = null
            for (oturum in oturumlar.sortedBy { it.baslangicMs }) {
                val onceki = mevcut
                if (onceki != null && oturum.baslangicMs - onceki.bitisMs <= BIRLESTIRME_ARALIGI_MS) {
                    mevcut = onceki.copy(bitisMs = maxOf(onceki.bitisMs, oturum.bitisMs))
                } else {
                    if (onceki != null) sonuc.add(onceki)
                    mevcut = oturum
                }
            }
            mevcut?.let { sonuc.add(it) }
        }
        return sonuc
    }
}
