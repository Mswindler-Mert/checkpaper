package app.checkpaper.android

import java.io.IOException
import java.time.LocalDate
import java.time.format.DateTimeParseException
import java.util.concurrent.atomic.AtomicLong
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/**
 * Çevrimdışı bekleyen tek bir manuel işaret kaydı.
 * `deger == null` o günün manuel işaretini silme isteğidir.
 */
data class BekleyenIsaret(
    val hedefId: String,
    val tarih: String,
    val deger: Double?,
    val not: String,
    /** Aynı değerli iki kararı birbirinden ayırır; sunucuya gitmez. */
    val damga: Long = 0L,
) {
    fun temiz(): BekleyenIsaret = copy(
        hedefId = hedefId.trim(),
        tarih = tarih.trim(),
        not = not.trim().take(Isaretler.EN_UZUN_NOT),
    )

    fun json(): JSONObject = JSONObject()
        .put("hedefId", hedefId)
        .put("tarih", tarih)
        .put("deger", deger ?: JSONObject.NULL)
        .put("not", not.trim().take(Isaretler.EN_UZUN_NOT))
        .apply { if (damga != 0L) put("damga", damga) }

    fun sunucuSatiri(): JSONObject = JSONObject()
        .put("goal_id", hedefId)
        .put("tarih", tarih)
        .put("deger", deger ?: JSONObject.NULL)
        .put("not", not.trim().take(Isaretler.EN_UZUN_NOT))

    companion object {
        fun jsondan(o: JSONObject): BekleyenIsaret? {
            val hedefId = o.optString("hedefId", "").trim()
            val tarih = o.optString("tarih", "").trim()
            if (hedefId.isEmpty() || tarih.isEmpty()) return null
            val deger = if (o.isNull("deger")) {
                null
            } else {
                o.optDouble("deger", Double.NaN).takeUnless { it.isNaN() } ?: return null
            }
            val not = o.optString("not", "").trim().take(Isaretler.EN_UZUN_NOT)
            return BekleyenIsaret(hedefId, tarih, deger, not, o.optLong("damga", 0L))
        }
    }
}

/** Bekleyen manuel işaret kuyruğunu JSON metni olarak saklayan depo sözleşmesi. */
interface IsaretKuyrukDeposu {
    var bekleyenIsaretlerJson: String?
}

/** Kuyruk boşaltma turunun özeti (test ve tanılama için). */
data class KuyrukBosaltmaSonucu(
    val gonderilen: Int,
    val kalan: Int,
    val reddedilen: Int,
    val hata: String? = null,
)

/**
 * Çevrimdışı tıkla-tik kuyruğu (saf JVM; Android sınıfı kullanmaz).
 * - Aynı `(hedefId, tarih)` için yeni karar gelirse eski kaydı günceller (tekilleştirme).
 * - Sunucu sınırlarına uyar (M7): en çok 20 kayıt, `bugun - 7 .. bugun + 1` tarih penceresi,
 *   en çok 200 karakter not.
 * - Kuyruktaki bekleyen kayıtları mevcut özet / hedef listesine optimistik olarak yansıtır.
 */
object IsaretKuyrugu {
    /** Sunucu `cihaz` ucu bir istekte en çok 20 manuel işaret kabul eder. */
    const val EN_COK_KAYIT = 20

    /** Sunucu tarih penceresi: `bugun - 7 .. bugun + 1`. */
    const val GECMIS_GUN = 7L
    const val GELECEK_GUN = 1L

    /** Depo okuma-yazması için; kısa tutulur, arayüz iş parçacığı da alır. */
    private val KILIT = Any()

    /** Ağ gönderimleri için: iki istek aynı anda yolda olup sunucuya ters sırayla varamaz. */
    private val GONDERIM_KILIDI = Any()

    private val sonDamga = AtomicLong(System.currentTimeMillis())

    fun oku(json: String?): List<BekleyenIsaret> {
        if (json.isNullOrBlank()) return emptyList()
        return try {
            val dizi = JSONArray(json)
            val sonuc = ArrayList<BekleyenIsaret>(dizi.length())
            for (i in 0 until dizi.length()) {
                val nesne = dizi.optJSONObject(i) ?: continue
                BekleyenIsaret.jsondan(nesne)?.let { sonuc.add(it) }
            }
            sonuc
        } catch (e: JSONException) {
            emptyList()
        }
    }

    fun yaz(liste: List<BekleyenIsaret>): String {
        val dizi = JSONArray()
        for (kayit in liste) {
            dizi.put(kayit.temiz().json())
        }
        return dizi.toString()
    }

    /** `bugun - 7 .. bugun + 1` penceresi dışında kalan ya da bozuk tarihli kayıtları atar. */
    fun temizleBayatlar(liste: List<BekleyenIsaret>, bugun: String): List<BekleyenIsaret> {
        val bugunTarih = tarihOku(bugun) ?: return liste
        val enErken = bugunTarih.minusDays(GECMIS_GUN)
        val enGec = bugunTarih.plusDays(GELECEK_GUN)
        return liste.filter { kayit ->
            val t = tarihOku(kayit.tarih) ?: return@filter false
            !t.isBefore(enErken) && !t.isAfter(enGec)
        }
    }

    /**
     * Kuyruğa yeni işaret ekler:
     * - Aynı `(hedefId, tarih)` varsa eski kaydı kaldırıp yenisini sona yazar (son karar kazanır).
     * - Bayat kayıtları temizler, kapasiteyi 20 ile sınırlar (fazlası en eskiden düşer).
     */
    fun ekle(
        mevcut: List<BekleyenIsaret>,
        yeni: BekleyenIsaret,
        bugun: String,
    ): List<BekleyenIsaret> {
        val temizYeni = yeni.temiz()
        if (temizYeni.hedefId.isEmpty() || temizYeni.tarih.isEmpty()) {
            return temizleBayatlar(mevcut, bugun).takeLast(EN_COK_KAYIT)
        }
        val guncel = ArrayList<BekleyenIsaret>(mevcut.size + 1)
        for (k in mevcut) {
            if (k.hedefId == temizYeni.hedefId && k.tarih == temizYeni.tarih) continue
            guncel.add(k)
        }
        guncel.add(temizYeni)
        return temizleBayatlar(guncel, bugun).takeLast(EN_COK_KAYIT)
    }

    /** Depoya doğrudan ekler ve yeni listeyi döner. Oku-değiştir-yaz kilitlidir (arayüz ve WorkManager aynı depoyu yazar). */
    fun ekle(depo: IsaretKuyrukDeposu, yeni: BekleyenIsaret, bugun: String): List<BekleyenIsaret> =
        synchronized(KILIT) {
            val guncel = ekle(oku(depo.bekleyenIsaretlerJson), yeni, bugun)
            kaydet(depo, guncel)
            guncel
        }

    /**
     * Kullanıcının kararını dokunduğu anda kuyruğa yazar (aynı hedef ve günün eski kararı düşer)
     * ve [gonderKarar]'a verilecek kaydı döner.
     */
    fun karar(depo: IsaretKuyrukDeposu, yeni: BekleyenIsaret, bugun: String): BekleyenIsaret {
        val kayit = yeni.temiz().copy(damga = sonDamga.incrementAndGet())
        ekle(depo, kayit, bugun)
        return kayit
    }

    /**
     * [karar] ile yazılan kaydı gönderir. Gönderim sürerken verilen yeni karar kuyrukta kalır:
     * yalnız gönderilen kaydın kendisi çıkarılır. Geçici hatada kayıt zaten kuyruktadır.
     */
    fun gonderKarar(
        istemci: EsitlemeIstemcisi,
        adres: String,
        anahtar: String,
        depo: IsaretKuyrukDeposu,
        kayit: BekleyenIsaret,
    ): IsaretGonderimSonucu = synchronized(GONDERIM_KILIDI) {
        val sonuc = Isaretler.gonderSonuc(
            istemci, adres, anahtar, kayit.hedefId, kayit.tarih, kayit.deger, kayit.not,
        )
        // Kalıcı redde de çıkar: sunucunun kabul etmeyeceği işaret bitmiş gibi görünmesin.
        if (sonuc !is IsaretGonderimSonucu.GeciciHata) cikar(depo, listOf(kayit))
        sonuc
    }

    /**
     * Gönderilmiş (ya da kalıcı reddedilmiş) kayıtları, gönderim sürerken eklenen yeni kararları
     * ezmeden çıkarır: yalnızca birebir aynı kayıtlar silinir.
     */
    private fun cikar(depo: IsaretKuyrukDeposu, silinecek: List<BekleyenIsaret>) {
        if (silinecek.isEmpty()) return
        synchronized(KILIT) {
            val mevcut = oku(depo.bekleyenIsaretlerJson)
            val kalan = mevcut.filterNot { m -> silinecek.any { it.temiz() == m.temiz() } }
            if (kalan.size != mevcut.size) kaydet(depo, kalan)
        }
    }

    /** Depodaki özet JSON'unu okuyup bekleyen işaretleri optimistik uygular (pano ve widget ortak). */
    fun optimistikOzet(ozetJson: String?, kuyrukJson: String?): WidgetOzeti? {
        val ozet = WidgetOzeti.jsondan(ozetJson) ?: return null
        val bekleyen = temizleBayatlar(oku(kuyrukJson), ozet.bugun)
        return ozeteUygula(ozet, bekleyen)
    }

    fun kaydet(depo: IsaretKuyrukDeposu, liste: List<BekleyenIsaret>) {
        depo.bekleyenIsaretlerJson = if (liste.isEmpty()) null else yaz(liste)
    }

    /** `cihaz` ucu için toplu `isaretler` JSON gövdesi. */
    fun govde(liste: List<BekleyenIsaret>): String {
        val dizi = JSONArray()
        for (kayit in liste) {
            dizi.put(kayit.sunucuSatiri())
        }
        return JSONObject().put("surum", Payload.SURUM).put("isaretler", dizi).toString()
    }

    /** Kuyruktaki bekleyen kayıtları kullanıcıya gösterilecek kısa durum metnine çevirir. */
    fun durumMetni(bekleyenSayisi: Int): String? =
        if (bekleyenSayisi <= 0) null else "Kuyrukta $bekleyenSayisi işaret bekliyor"

    /**
     * Kuyruktaki `bugun` tarihli bekleyen işaretleri `IsaretHedefi` listesine optimistik uygular.
     * Kullanıcı çevrimdışı tik attığında pencere ve haplar yeni değeri anında gösterir.
     */
    fun hedeflereUygula(
        hedefler: List<IsaretHedefi>,
        kuyruk: List<BekleyenIsaret>,
        bugun: String,
    ): List<IsaretHedefi> {
        if (kuyruk.isEmpty() || hedefler.isEmpty()) return hedefler
        val bugunkuler = HashMap<String, BekleyenIsaret>()
        for (k in kuyruk) {
            if (k.tarih == bugun) bugunkuler[k.hedefId] = k
        }
        if (bugunkuler.isEmpty()) return hedefler
        return hedefler.map { hedef ->
            val bekleyen = bugunkuler[hedef.hedefId] ?: return@map hedef
            hedef.copy(
                bugunkuDeger = bekleyen.deger,
                not = if (bekleyen.deger == null) "" else bekleyen.not,
            )
        }
    }

    /**
     * Kuyruktaki `ozet.bugun` tarihli bekleyen işaretleri hem `isaretHedefleri`'ne hem de
     * günlük `kartlar`'a optimistik uygular; pano çevrimdışı işareti anında yansıtır.
     */
    fun ozeteUygula(ozet: WidgetOzeti, kuyruk: List<BekleyenIsaret>): WidgetOzeti {
        if (kuyruk.isEmpty()) return ozet
        val bugunkuler = HashMap<String, BekleyenIsaret>()
        for (k in kuyruk) {
            if (k.tarih == ozet.bugun) bugunkuler[k.hedefId] = k
        }
        if (bugunkuler.isEmpty()) return ozet

        val yeniHedefler = hedeflereUygula(ozet.isaretHedefleri, kuyruk, ozet.bugun)
        val yeniKartlar = ozet.kartlar.map { kart ->
            val bekleyen = bugunkuler[kart.hedefId] ?: return@map kart
            kartaUygula(kart, bekleyen.deger)
        }
        return ozet.copy(kartlar = yeniKartlar, isaretHedefleri = yeniHedefler)
    }

    private fun kartaUygula(kart: WidgetKarti, deger: Double?): WidgetKarti {
        if (deger == null) {
            return kart.copy(
                deger = null,
                degerMetni = "—",
                sonuc = "yok",
                oran = 0,
            )
        }
        val tam = kart.tamEsik
        val yeniSonuc = if (kart.yon == "en_az") {
            if (deger >= tam) "tam" else "yok"
        } else {
            if (deger <= tam) "tam" else "yok"
        }
        val oranDeger = if (tam <= 0.0) {
            if (kart.yon == "en_cok") (if (deger > 0.0) 1.0 else 0.0) else 1.0
        } else {
            deger / tam
        }
        val yeniOran = (oranDeger.coerceIn(0.0, 1.0) * 100).toInt()
        return kart.copy(
            deger = deger,
            degerMetni = OzetHesabi.sayi(deger),
            sonuc = yeniSonuc,
            oran = yeniOran,
        )
    }

    /**
     * Depodaki bekleyen işaretleri sunucuya gönderir:
     * - Önce bayat kayıtları (`bugun - 7 .. bugun + 1` dışı) budar ve 20 kayıtla sınırlar.
     * - Toplu gönderimde `200..299` alırsa kuyruğu temizler.
     * - `401`/`403` yetki hatasında kuyruğu korur ve hemen durur (sonsuz döngü yok).
     * - `IOException` / `5xx` / `429` geçici hatasında kuyruğu korur (sonraki eşitlemede denenir).
     * - `400` gelirse kayıtları tek tek dener: geçerliler gönderilir, bozuk olan düşürülür.
     */
    fun bosalt(
        istemci: EsitlemeIstemcisi,
        adres: String,
        anahtar: String,
        depo: IsaretKuyrukDeposu,
        bugun: String,
    ): KuyrukBosaltmaSonucu = synchronized(GONDERIM_KILIDI) {
        bosaltKilitli(istemci, adres, anahtar, depo, bugun)
    }

    private fun bosaltKilitli(
        istemci: EsitlemeIstemcisi,
        adres: String,
        anahtar: String,
        depo: IsaretKuyrukDeposu,
        bugun: String,
    ): KuyrukBosaltmaSonucu {
        val temiz = synchronized(KILIT) {
            val ham = oku(depo.bekleyenIsaretlerJson)
            val t = temizleBayatlar(ham, bugun).takeLast(EN_COK_KAYIT)
            if (t.size != ham.size) kaydet(depo, t)
            t
        }
        if (temiz.isEmpty()) return KuyrukBosaltmaSonucu(0, 0, 0)

        val topluYanit = try {
            istemci.gonder(adres, anahtar, govde(temiz))
        } catch (e: IOException) {
            return KuyrukBosaltmaSonucu(0, temiz.size, 0, "Ağ hatası")
        }

        return when {
            topluYanit.kod in 200..299 -> {
                cikar(depo, temiz)
                KuyrukBosaltmaSonucu(temiz.size, kalanSayisi(depo), 0)
            }
            topluYanit.kod == 400 -> tekTekBosalt(istemci, adres, anahtar, depo, temiz)
            // 401/403/429/5xx: kuyruk korunur, sonraki eşitlemede yeniden denenir.
            else -> KuyrukBosaltmaSonucu(
                0,
                temiz.size,
                0,
                Payload.hataOzeti(topluYanit.kod, topluYanit.govde),
            )
        }
    }

    private fun kalanSayisi(depo: IsaretKuyrukDeposu): Int = oku(depo.bekleyenIsaretlerJson).size

    private fun tekTekBosalt(
        istemci: EsitlemeIstemcisi,
        adres: String,
        anahtar: String,
        depo: IsaretKuyrukDeposu,
        liste: List<BekleyenIsaret>,
    ): KuyrukBosaltmaSonucu {
        var gonderilen = 0
        var reddedilen = 0
        val bitenler = ArrayList<BekleyenIsaret>()
        var sonHata: String? = null

        for (kayit in liste) {
            val yanit = try {
                istemci.gonder(
                    adres,
                    anahtar,
                    Isaretler.govde(kayit.hedefId, kayit.tarih, kayit.deger, kayit.not),
                )
            } catch (e: IOException) {
                sonHata = "Ağ hatası"
                break
            }
            when {
                yanit.kod in 200..299 -> {
                    gonderilen += 1
                    bitenler.add(kayit)
                }
                yanit.kod == 400 -> {
                    reddedilen += 1
                    bitenler.add(kayit)
                }
                else -> {
                    sonHata = Payload.hataOzeti(yanit.kod, yanit.govde)
                    break
                }
            }
        }

        cikar(depo, bitenler)
        return KuyrukBosaltmaSonucu(gonderilen, kalanSayisi(depo), reddedilen, sonHata)
    }

    private fun tarihOku(metin: String): LocalDate? = try {
        LocalDate.parse(metin)
    } catch (e: DateTimeParseException) {
        null
    }
}
