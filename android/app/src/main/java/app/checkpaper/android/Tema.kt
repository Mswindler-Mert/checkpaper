package app.checkpaper.android

/**
 * Masaüstü arkaplanıyla (`apps/wallpaper/src/index.css`) aynı dört tema. Renkler ARGB `Int`
 * (`0xAARRGGBB`); telefon ana ekranı ve widget aynı paleti kullanır. Kimlikler Lively ile aynıdır.
 */
enum class Tema(
    val kimlik: String,
    val ad: String,
    /** Zemin geçişi: üst-sol → alt-sağ. */
    val zemin1: Int,
    val zemin2: Int,
    val zemin3: Int,
    /** Işık lekeleri (yarı saydam). */
    val isik1: Int,
    val isik2: Int,
    val isik3: Int,
    /** Selam, "GÜN" etiketi gibi vurgu yazıları. */
    val vurgu: Int,
    /** Saat yazısının alt rengi (üstü beyaz). */
    val saatAlt: Int,
    /** Dağ silüetleri: arka ve ön. */
    val dagArka: Int,
    val dagOn: Int,
) {
    GECE(
        "gece", "Gece Göğü",
        0xFF0A0B1A.toInt(), 0xFF0D0F1F.toInt(), 0xFF120A1C.toInt(),
        0x616366F1, 0x38EC4899, 0x3814B8A6,
        0xFFA5B4FC.toInt(), 0xFFC7D2FE.toInt(), 0xFF141027.toInt(), 0xFF07070D.toInt(),
    ),
    GUN_BATIMI(
        "gunbatimi", "Gün Batımı",
        0xFF1A0D1F.toInt(), 0xFF2A1022.toInt(), 0xFF3B1418.toInt(),
        0x6BFB923C, 0x52F43F5E, 0x40A855F7,
        0xFFFDBA74.toInt(), 0xFFFED7AA.toInt(), 0xFF3A1430.toInt(), 0xFF120610.toInt(),
    ),
    KUZEY(
        "kuzey", "Kuzey Işıkları",
        0xFF03110F.toInt(), 0xFF061A1A.toInt(), 0xFF0A0F1C.toInt(),
        0x6610B981, 0x3822D3EE, 0x4084CC16,
        0xFF6EE7B7.toInt(), 0xFFA7F3D0.toInt(), 0xFF0B2422.toInt(), 0xFF020807.toInt(),
    ),
    OKYANUS(
        "okyanus", "Okyanus",
        0xFF020617.toInt(), 0xFF06122B.toInt(), 0xFF0B1A3A.toInt(),
        0x663B82F6, 0x400EA5E9, 0x386366F1,
        0xFF7DD3FC.toInt(), 0xFFBAE6FD.toInt(), 0xFF0B2147.toInt(), 0xFF020617.toInt(),
    ),
    ;

    companion object {
        val VARSAYILAN = GECE

        fun coz(kimlik: String?): Tema = entries.firstOrNull { it.kimlik == kimlik } ?: VARSAYILAN

        /** Hedeflere sırayla verilen renkler (halka, ray, nokta); masaüstüyle aynı sıra. */
        val HEDEF_RENKLERI: List<Int> = listOf(
            0xFFFBBF24.toInt(), 0xFF818CF8.toInt(), 0xFFF472B6.toInt(), 0xFF34D399.toInt(),
            0xFF22D3EE.toInt(), 0xFFA78BFA.toInt(), 0xFFFB7185.toInt(), 0xFFA3E635.toInt(),
        )

        fun hedefRengi(sira: Int): Int = HEDEF_RENKLERI[Math.floorMod(sira, HEDEF_RENKLERI.size)]

        // Ortak koyu arayüz renkleri
        const val YAZI = 0xFFEEF0F6.toInt()
        const val SOLUK = 0xFF9AA0B4.toInt()
        const val CAM = 0x17FFFFFF
        const val CAM_KENAR = 0x17FFFFFF
        const val YESIL = 0xFF34D399.toInt()
        const val TURUNCU = 0xFFFB923C.toInt()
        const val KIRMIZI = 0xFFF87171.toInt()
        const val BRONZ = 0xFFD08A54.toInt()
        const val KALKAN = 0xFF7DD3FC.toInt()
    }
}
