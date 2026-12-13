package app.checkpaper.android

/**
 * Buluta gönderilebilecek Android uygulamaları. Liste `packages/core/src/uygulamalar.ts` içindeki
 * `IZINLI_UYGULAMALAR` paket adlarının alt kümesidir (birim testi uyumu denetler). Başka hiçbir uygulama
 * izlenmez ve gönderilmez.
 *
 * Kategori: sosyal medya uygulamaları `sosyal` (sosyal medya toplamı ve gece kuralına girer); YouTube
 * `diger` gönderilir, yalnızca `youtube_dk` metriğine girer ve sosyal toplamı şişirmez.
 */
object Uygulamalar {
    data class Tanim(val paket: String, val kategori: String)

    val izlenen: Map<String, Tanim> = listOf(
        Tanim("com.instagram.android", "sosyal"),
        Tanim("com.twitter.android", "sosyal"),
        Tanim("com.zhiliaoapp.musically", "sosyal"),
        Tanim("com.google.android.youtube", "diger"),
    ).associateBy { it.paket }

    fun kategori(paket: String): String? = izlenen[paket]?.kategori
}
