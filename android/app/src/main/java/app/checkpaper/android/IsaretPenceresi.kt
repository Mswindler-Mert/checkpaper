package app.checkpaper.android

import android.app.Activity
import android.app.AlertDialog
import android.text.InputType
import android.widget.EditText
import android.widget.Toast
import java.util.concurrent.Executors

/**
 * Manuel tik penceresi: "Tamamlandı" (tam eşik), antrenman için Push/Pull/Bacak, elle değer, işareti kaldır.
 * Gönderim arka planda yapılır; başarıda özet yenilenir ve `bitti` ana iş parçacığında çağrılır.
 */
object IsaretPenceresi {
    private val yurutucu = Executors.newSingleThreadExecutor()

    fun ac(etkinlik: Activity, hedef: IsaretHedefi, tarih: String, bitti: () -> Unit) {
        val secenekler = ArrayList<Pair<String, () -> Unit>>()
        val antrenman = hedef.metrik == "antrenman_sayisi"
        if (antrenman) {
            // Haftalık antrenman: o güne 1 antrenman ve türü (sıradaki antrenman döngüsü nottan okur).
            for (tur in Isaretler.ANTRENMAN_TURLERI) {
                secenekler.add("$tur yapıldı" to { gonder(etkinlik, hedef, tarih, 1.0, tur, bitti = bitti) })
            }
        } else {
            val tam = if (hedef.tamEsik > 0) hedef.tamEsik else 1.0
            val etiket = if (hedef.yon == "en_az") {
                "Tamamlandı (${Tempo.miktar(tam, hedef.birim)})"
            } else {
                "Limit içinde kaldım (0 ${hedef.birim})"
            }
            val deger = if (hedef.yon == "en_az") tam else 0.0
            secenekler.add(etiket to { gonder(etkinlik, hedef, tarih, deger, "", bitti = bitti) })
        }
        secenekler.add("Değer gir…" to { degerSor(etkinlik, hedef, tarih, bitti) })
        if (hedef.bugunkuDeger != null) {
            secenekler.add("Bugünkü işareti kaldır" to { gonder(etkinlik, hedef, tarih, null, "", bitti = bitti) })
        }

        val mevcut = hedef.bugunkuDeger?.let {
            "\nBugün: ${Tempo.miktar(it, hedef.birim)}" + if (hedef.not.isNotEmpty()) " · ${hedef.not}" else ""
        }.orEmpty()
        AlertDialog.Builder(etkinlik)
            .setTitle(hedef.baslik + mevcut)
            .setItems(secenekler.map { it.first }.toTypedArray()) { _, i -> secenekler[i].second() }
            .setNegativeButton("Vazgeç", null)
            .show()
    }

    private fun degerSor(etkinlik: Activity, hedef: IsaretHedefi, tarih: String, bitti: () -> Unit) {
        val girdi = EditText(etkinlik).apply {
            inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL
            hint = hedef.birim
            hedef.bugunkuDeger?.let { setText(OzetHesabi.sayi(it)) }
        }
        AlertDialog.Builder(etkinlik)
            .setTitle("${hedef.baslik}: bugünkü değer (${hedef.birim})")
            .setView(girdi)
            .setPositiveButton("Kaydet") { _, _ ->
                // "1.234,5" (Türkçe) ve "1.5" (nokta ondalık) ikisi de kabul edilir.
                val metin = girdi.text.toString().trim()
                val deger = (if (metin.contains(',')) metin.replace(".", "").replace(',', '.') else metin)
                    .toDoubleOrNull()
                if (deger == null || deger < 0) {
                    Toast.makeText(etkinlik, "Geçerli bir sayı gir", Toast.LENGTH_SHORT).show()
                } else {
                    gonder(etkinlik, hedef, tarih, deger, hedef.not, bitti = bitti)
                }
            }
            .setNegativeButton("Vazgeç", null)
            .show()
    }

    /** `sessiz`: başarı ve çevrimdışı kayıt için ayrıca bildirim balonu gösterilmez (hata her zaman yazılır). */
    fun gonder(
        etkinlik: Activity,
        hedef: IsaretHedefi,
        tarih: String,
        deger: Double?,
        not: String,
        sessiz: Boolean = false,
        bitti: () -> Unit,
    ) {
        val depo = Depo(etkinlik)
        val adres = depo.sunucuAdresi
        val anahtar = depo.anahtar
        if (adres == null || anahtar == null) {
            Toast.makeText(etkinlik, "Önce cihazı eşleştir", Toast.LENGTH_LONG).show()
            return
        }
        val uygulama = etkinlik.applicationContext
        yurutucu.execute {
            val sonuc = Isaretler.gonderSonuc(
                HttpEsitlemeIstemcisi(),
                adres,
                anahtar,
                hedef.hedefId,
                tarih,
                deger,
                not,
            )
            val metin = when (sonuc) {
                IsaretGonderimSonucu.Basarili -> {
                    IsaretKuyrugu.kaldir(depo, hedef.hedefId, tarih)
                    // Özeti yeniden çek: pano, widget ve bildirimler yeni değeri görsün.
                    try {
                        WidgetYenileyici.yenile(uygulama)
                    } catch (e: Exception) {
                        // Önbellek bir sonraki eşitlemede yenilenir.
                    }
                    if (deger == null) "İşaret kaldırıldı" else "${hedef.baslik} işaretlendi"
                }
                is IsaretGonderimSonucu.GeciciHata -> {
                    IsaretKuyrugu.ekle(
                        depo,
                        BekleyenIsaret(hedef.hedefId, tarih, deger, not),
                        bugun = tarih,
                    )
                    EsitlemeYonetici.kuyrukIcinPlanla(uygulama)
                    // Widget bekleyen işareti hemen göstersin (ağa çıkmadan yeniden çizer).
                    try {
                        WidgetGoruntusu.hepsiniCiz(uygulama)
                    } catch (e: Exception) {
                        // Çizim bir sonraki yenilemede tamamlanır.
                    }
                    "Çevrimdışı kaydedildi, ağ gelince gönderilecek"
                }
                is IsaretGonderimSonucu.KaliciHata -> {
                    // Sunucunun kabul etmeyeceği işaret kuyrukta kalıp bitmiş gibi görünmesin.
                    IsaretKuyrugu.kaldir(depo, hedef.hedefId, tarih)
                    sonuc.mesaj
                }
            }
            etkinlik.runOnUiThread {
                if (etkinlik.isFinishing || etkinlik.isDestroyed) return@runOnUiThread
                if (!sessiz || sonuc is IsaretGonderimSonucu.KaliciHata) {
                    Toast.makeText(etkinlik, metin, Toast.LENGTH_SHORT).show()
                }
                bitti()
            }
        }
    }
}
