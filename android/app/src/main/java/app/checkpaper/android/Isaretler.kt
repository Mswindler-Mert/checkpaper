package app.checkpaper.android

import java.io.IOException
import org.json.JSONArray
import org.json.JSONObject

/**
 * Telefondan manuel tik: bugün işaretlenebilecek hedef (günlük ya da haftalık, bitmemiş, sürümü olan).
 * `bugunkuDeger`/`not`: o gün için zaten bir manuel işaret varsa değeri.
 */
data class IsaretHedefi(
    val hedefId: String,
    val baslik: String,
    val metrik: String,
    val periyot: String,
    val yon: String,
    val birim: String,
    val tamEsik: Double,
    val bugunkuDeger: Double?,
    val not: String,
) {
    fun json(): JSONObject = JSONObject()
        .put("hedefId", hedefId).put("baslik", baslik).put("metrik", metrik).put("periyot", periyot)
        .put("yon", yon).put("birim", birim).put("tamEsik", tamEsik).put("not", not)
        .also { if (bugunkuDeger != null) it.put("bugunkuDeger", bugunkuDeger) }

    companion object {
        fun jsondan(o: JSONObject) = IsaretHedefi(
            hedefId = o.getString("hedefId"),
            baslik = o.getString("baslik"),
            metrik = o.optString("metrik"),
            periyot = o.optString("periyot", "gunluk"),
            yon = o.optString("yon", "en_az"),
            birim = o.optString("birim"),
            tamEsik = o.optDouble("tamEsik", 0.0),
            bugunkuDeger = if (o.has("bugunkuDeger")) o.getDouble("bugunkuDeger") else null,
            not = o.optString("not"),
        )
    }
}

/** Manuel işaretin seçimi, gövdesi ve gönderimi (`cihaz` ucu, `isaretler` alanı). */
object Isaretler {
    /** Sunucu kuralıyla aynı: en çok 200 karakter not. */
    const val EN_UZUN_NOT = 200

    /** Antrenman türleri (core `siradakiAntrenman` döngüsü): not olarak yazılır. */
    val ANTRENMAN_TURLERI = listOf("Push", "Pull", "Bacak")

    fun hedefleriOku(veri: JSONObject, bugun: String): List<IsaretHedefi> {
        val surumler = HashMap<String, MutableList<JSONObject>>()
        val sd = veri.optJSONArray("goal_versions") ?: JSONArray()
        for (i in 0 until sd.length()) {
            val s = sd.optJSONObject(i) ?: continue
            surumler.getOrPut(s.optString("goal_id")) { ArrayList() }.add(s)
        }
        val isaretler = HashMap<String, JSONObject>()
        val md = veri.optJSONArray("manual_marks") ?: JSONArray()
        for (i in 0 until md.length()) {
            val m = md.optJSONObject(i) ?: continue
            if (m.optString("tarih") == bugun) isaretler[m.optString("goal_id")] = m
        }

        val liste = ArrayList<Pair<Int, IsaretHedefi>>()
        val hd = veri.optJSONArray("goals") ?: return emptyList()
        for (i in 0 until hd.length()) {
            val g = hd.optJSONObject(i) ?: continue
            val id = g.optString("id")
            val bitis = if (g.isNull("bitis_tarihi")) "" else g.optString("bitis_tarihi")
            if (bitis.isNotEmpty() && bugun > bitis) continue
            // Bugün geçerli sürüm: başlangıcı bugün ya da önce olanların en geçi.
            val surum = surumler[id].orEmpty()
                .filter { it.optString("gecerli_baslangic") <= bugun }
                .maxByOrNull { it.optString("gecerli_baslangic") } ?: continue
            val metrik = g.optString("metrik")
            val isaret = isaretler[id]
            liste.add(
                g.optInt("sira") to IsaretHedefi(
                    hedefId = id,
                    baslik = g.optString("baslik"),
                    metrik = metrik,
                    periyot = g.optString("periyot", "gunluk"),
                    yon = g.optString("yon", "en_az"),
                    birim = OzetHesabi.birim(metrik),
                    tamEsik = surum.optDouble("tam_esik", 0.0),
                    bugunkuDeger = isaret?.optDouble("deger", Double.NaN)?.takeUnless { it.isNaN() },
                    not = isaret?.optString("not").orEmpty(),
                ),
            )
        }
        return liste.sortedWith(compareBy({ it.first }, { it.second.hedefId })).map { it.second }
    }

    /** `deger == null`: o günün işaretini sil. */
    fun govde(hedefId: String, tarih: String, deger: Double?, not: String): String {
        val satir = JSONObject().put("goal_id", hedefId).put("tarih", tarih)
            .put("deger", deger ?: JSONObject.NULL)
            .put("not", not.trim().take(EN_UZUN_NOT))
        return JSONObject().put("surum", Payload.SURUM).put("isaretler", JSONArray().put(satir)).toString()
    }

    /** Tek bir işareti gönderir. Başarıda `null`, aksi halde kısa hata metni. Ağ çağrısı yapar. */
    fun gonder(
        istemci: EsitlemeIstemcisi,
        adres: String,
        anahtar: String,
        hedefId: String,
        tarih: String,
        deger: Double?,
        not: String,
    ): String? {
        val yanit = try {
            istemci.gonder(adres, anahtar, govde(hedefId, tarih, deger, not))
        } catch (e: IOException) {
            return "Gönderilemedi: ağ hatası"
        }
        return when (yanit.kod) {
            in 200..299 -> null
            403 -> "Bu cihaz anahtarının yazma izni yok"
            else -> "Gönderilemedi: " + Payload.hataOzeti(yanit.kod, yanit.govde)
        }
    }
}
