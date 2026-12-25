package app.checkpaper.android

import java.io.IOException
import java.time.Instant
import java.time.ZoneId

data class SunucuYaniti(val kod: Int, val govde: String)

interface EsitlemeIstemcisi {
    @Throws(IOException::class)
    fun gonder(adres: String, anahtar: String, govde: String): SunucuYaniti
}

interface OlayKaynagi {
    fun olaylar(baslangicMs: Long, bitisMs: Long): List<OlayKaydi>
}

/** Ana ekranda gösterilen eşitleme durumu. */
interface DurumDeposu {
    var sonBasariliMs: Long
    var sonDenemeMs: Long
    var sonHata: String?

    /** Bir sonraki taramanın başlangıcı (`OturumToplayici.bolmeyenBaslangic`); 0 = henüz yok. */
    var sonrakiTaramaMs: Long

    /** Eşleştirme değişince çağrılır: yeni cihaz satırı için ilk eşitleme son 36 saati baştan tarar. */
    fun eslesmeDurumunuSifirla() {
        sonBasariliMs = 0L
        sonDenemeMs = 0L
        sonHata = null
        sonrakiTaramaMs = 0L
    }
}

sealed interface EsitlemeSonucu {
    data class Basarili(val gonderilen: Int, val reddedilen: Int) : EsitlemeSonucu
    data class Basarisiz(val ozet: String) : EsitlemeSonucu
}

/**
 * Olayları okur, oturumlara çevirir ve sunucuya gönderir.
 *  - İlk eşitlemede son 36 saat, sonrakilerde son başarılı eşitlemeden 2 saat öncesi taranır (en fazla 3 gün).
 *    O an bir oturumun ortasına düşüyorsa tarama oturumun başından başlar; böylece uzun oturumun başlangıcı ve
 *    kimliği değişmez, bitişi uzar. Örtüşme zararsızdır: kimlik sabit olduğundan sunucu aynı satırı günceller.
 *  - Hiç oturum olmasa da bir istek atılır (boş dizi): eşleştirmeyi doğrular, sunucuda `son_gorulme` güncellenir.
 *  - Sunucu bir parçayı 400 ile reddederse oturumlar tek tek denenir; yalnızca bozuk olan atılır, kuyruk takılmaz.
 *  - 401, 403, 5xx ve ağ hatalarında durulur; `sonBasariliMs` ve tarama başlangıcı ilerlemez, sonraki deneme
 *    aynı veriyi tekrar gönderir.
 */
class Esitleyici(
    private val kaynak: OlayKaynagi,
    private val istemci: EsitlemeIstemcisi,
    private val depo: DurumDeposu,
    private val isaretKuyrugu: IsaretKuyrukDeposu?,
    private val bugunTarihi: (Long) -> String = { ms ->
        Instant.ofEpochMilli(ms).atZone(ZoneId.systemDefault()).toLocalDate().toString()
    },
    private val izinVarMi: () -> Boolean,
) {
    constructor(
        kaynak: OlayKaynagi,
        istemci: EsitlemeIstemcisi,
        depo: DurumDeposu,
        izinVarMi: () -> Boolean,
    ) : this(
        kaynak = kaynak,
        istemci = istemci,
        depo = depo,
        isaretKuyrugu = null,
        izinVarMi = izinVarMi,
    )
    private sealed interface ParcaSonucu {
        data object Tamam : ParcaSonucu
        data class Reddedildi(val ozet: String) : ParcaSonucu
        data class Hata(val ozet: String) : ParcaSonucu
    }

    fun esitle(adres: String, anahtar: String, simdiMs: Long): EsitlemeSonucu =
        synchronized(KILIT) { esitleKilitli(adres, anahtar, simdiMs) }

    private fun esitleKilitli(adres: String, anahtar: String, simdiMs: Long): EsitlemeSonucu {
        depo.sonDenemeMs = simdiMs
        // Çevrimdışı manuel işaretler oturum eşitlemesinin sonucundan bağımsız boşaltılır.
        bekleyenIsaretleriBosalt(adres, anahtar, simdiMs)
        if (!izinVarMi()) return basarisiz("Kullanım erişimi izni verilmemiş")

        val baslangicMs = when {
            depo.sonBasariliMs <= 0L -> simdiMs - ILK_GERI_ALIS_MS
            // 0.5.0 öncesinden güncellenen kurulumda henüz kayıtlı başlangıç yoktur.
            depo.sonrakiTaramaMs <= 0L ->
                maxOf(simdiMs - EN_FAZLA_GERI_ALIS_MS, depo.sonBasariliMs - ORTUSME_MS)
            else -> maxOf(simdiMs - EN_FAZLA_GERI_ALIS_MS, depo.sonrakiTaramaMs)
        }

        val olaylar = try {
            kaynak.olaylar(baslangicMs, simdiMs)
        } catch (e: SecurityException) {
            return basarisiz("Kullanım erişimi reddedildi")
        } catch (e: RuntimeException) {
            return basarisiz("Olaylar okunamadı: ${e.javaClass.simpleName}")
        }
        val oturumlar = OturumToplayici.topla(olaylar, simdiMs)

        val parcalar: List<List<Oturum>> =
            if (oturumlar.isEmpty()) listOf(emptyList()) else oturumlar.chunked(Payload.PARCA_BOYUTU)

        var gonderilen = 0
        var reddedilen = 0
        var sonRed: String? = null

        for (parca in parcalar) {
            when (val sonuc = parcaGonder(adres, anahtar, parca)) {
                ParcaSonucu.Tamam -> gonderilen += parca.size
                is ParcaSonucu.Hata -> return basarisiz(sonuc.ozet)
                is ParcaSonucu.Reddedildi -> {
                    if (parca.size <= 1) {
                        reddedilen += parca.size
                        sonRed = sonuc.ozet
                        continue
                    }
                    for (tek in parca) {
                        when (val tekSonuc = parcaGonder(adres, anahtar, listOf(tek))) {
                            ParcaSonucu.Tamam -> gonderilen += 1
                            is ParcaSonucu.Hata -> return basarisiz(tekSonuc.ozet)
                            is ParcaSonucu.Reddedildi -> {
                                reddedilen += 1
                                sonRed = tekSonuc.ozet
                            }
                        }
                    }
                }
            }
        }

        depo.sonBasariliMs = simdiMs
        depo.sonrakiTaramaMs = OturumToplayici.bolmeyenBaslangic(olaylar, simdiMs, simdiMs - ORTUSME_MS)
        depo.sonHata = if (reddedilen > 0) "$reddedilen oturum reddedildi (${sonRed.orEmpty()})" else null
        return EsitlemeSonucu.Basarili(gonderilen, reddedilen)
    }

    private fun bekleyenIsaretleriBosalt(adres: String, anahtar: String, simdiMs: Long) {
        val kuyruk = isaretKuyrugu ?: return
        IsaretKuyrugu.bosalt(istemci, adres, anahtar, kuyruk, bugunTarihi(simdiMs))
    }

    private fun parcaGonder(adres: String, anahtar: String, parca: List<Oturum>): ParcaSonucu {
        val govde = Payload.oturumlarGovdesi(parca)
        return try {
            val yanit = istemci.gonder(adres, anahtar, govde)
            when {
                yanit.kod in 200..299 -> ParcaSonucu.Tamam
                yanit.kod == 400 -> ParcaSonucu.Reddedildi(Payload.hataOzeti(yanit.kod, yanit.govde))
                else -> ParcaSonucu.Hata(Payload.hataOzeti(yanit.kod, yanit.govde))
            }
        } catch (e: IOException) {
            ParcaSonucu.Hata("Ağ hatası: ${e.javaClass.simpleName}")
        }
    }

    private fun basarisiz(ozet: String): EsitlemeSonucu {
        depo.sonHata = ozet
        return EsitlemeSonucu.Basarisiz(ozet)
    }

    companion object {
        const val ILK_GERI_ALIS_MS = 36L * 60 * 60 * 1000
        const val EN_FAZLA_GERI_ALIS_MS = 3L * 24 * 60 * 60 * 1000
        const val ORTUSME_MS = 2L * 60 * 60 * 1000
        private val KILIT = Any()
    }
}
