package app.checkpaper.android

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.InputType
import android.util.TypedValue
import android.view.View
import android.view.WindowInsets
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import java.text.DateFormat
import java.util.Date
import java.util.Locale

/**
 * Tek ekran: eşleştirme, izinler ve eşitleme durumu. Arayüz kodla kurulur (ek kütüphane gerekmez).
 * Burada hesap yapılmaz; iş mantığı `Esitleyici` ve `OturumToplayici`dadır.
 */
class MainActivity : Activity() {
    private lateinit var depo: Depo

    private lateinit var eslesmeDurumu: TextView
    private lateinit var sunucuGirdisi: EditText
    private lateinit var anahtarGirdisi: EditText
    private lateinit var kaldirDugmesi: Button
    private lateinit var izinDurumu: TextView
    private lateinit var pilDurumu: TextView
    private lateinit var esitleDugmesi: Button
    private lateinit var sonEsitleme: TextView
    private lateinit var sonHata: TextView

    @Volatile
    private var esitleniyor = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        depo = Depo(this)
        setContentView(arayuzuKur())
    }

    override fun onResume() {
        super.onResume()
        if (depo.eslesmisMi()) {
            EsitlemeYonetici.planla(this)
            // Uygulama açılışında otomatik eşitleme (30 sn içinde tekrar denenmez).
            val sonDeneme = depo.sonDenemeMs
            if (KullanimIzni.verilmisMi(this) && System.currentTimeMillis() - sonDeneme > 30_000L) {
                esitle(elle = false)
            }
        }
        guncelle()
    }

    // ------------------------------------------------------------------ Eylemler

    private fun eslestir() {
        val adres = Eslestirme.sunucuAdresiniNormallestir(sunucuGirdisi.text.toString())
        if (adres == null) {
            bildir("Adres https:// ile başlamalı (örn. https://abc.supabase.co)")
            return
        }
        val anahtar = anahtarGirdisi.text.toString().trim()
        if (!Eslestirme.anahtarGecerliMi(anahtar)) {
            bildir("Anahtar ck_xxxxxxxx_… biçiminde olmalı (panelde Cihazlar sayfası)")
            return
        }
        depo.eslestir(adres, anahtar)
        anahtarGirdisi.text.clear()
        EsitlemeYonetici.planla(this)
        guncelle()
        esitle(elle = true)
    }

    private fun eslesmeyiKaldir() {
        EsitlemeYonetici.planiKaldir(this)
        depo.eslesmeyiKaldir()
        guncelle()
    }

    private fun esitle(elle: Boolean) {
        if (esitleniyor || !depo.eslesmisMi()) return
        esitleniyor = true
        guncelle()
        Thread {
            val sonuc = EsitlemeYonetici.calistir(applicationContext)
            runOnUiThread {
                esitleniyor = false
                if (isFinishing || isDestroyed) return@runOnUiThread
                guncelle()
                if (elle) {
                    bildir(
                        when (sonuc) {
                            is EsitlemeSonucu.Basarili -> "Eşitlendi (${sonuc.gonderilen} oturum)"
                            is EsitlemeSonucu.Basarisiz -> "Eşitlenemedi: ${sonuc.ozet}"
                            null -> "Önce eşleştir"
                        },
                    )
                }
            }
        }.start()
    }

    private fun ayarAc(vararg eylemler: String) {
        for (eylem in eylemler) {
            try {
                startActivity(Intent(eylem))
                return
            } catch (e: ActivityNotFoundException) {
                // sıradaki eylemi dene
            }
        }
        startActivity(
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")),
        )
    }

    // ------------------------------------------------------------------ Görünüm

    private fun guncelle() {
        val eslesmis = depo.eslesmisMi()
        val anahtar = depo.anahtar
        val adres = depo.sunucuAdresi

        when {
            eslesmis && anahtar != null ->
                durum(eslesmeDurumu, true, "Eşleşti · ${Eslestirme.anahtarOnegi(anahtar)}_… · $adres")

            adres != null ->
                durum(eslesmeDurumu, false, "Anahtar okunamadı; yeniden eşleştir")

            else -> durum(eslesmeDurumu, false, "Eşleşmedi")
        }
        kaldirDugmesi.isEnabled = adres != null

        val izin = KullanimIzni.verilmisMi(this)
        durum(izinDurumu, izin, if (izin) "Kullanım erişimi verildi" else "Kullanım erişimi verilmedi")

        val kisitsiz = PilKisitlamasi.kisitsizMi(this)
        durum(
            pilDurumu,
            kisitsiz,
            if (kisitsiz) "Pil kısıtlaması kapalı" else "Pil kısıtlaması açık (arka plan eşitlemesi gecikebilir)",
        )

        esitleDugmesi.isEnabled = eslesmis && !esitleniyor
        esitleDugmesi.text = if (esitleniyor) "Eşitleniyor…" else "Şimdi eşitle"

        val sonBasarili = depo.sonBasariliMs
        sonEsitleme.text = if (sonBasarili > 0L) {
            "Son başarılı eşitleme: ${tarihMetni(sonBasarili)}"
        } else {
            "Henüz başarılı eşitleme yok"
        }

        val hata = depo.sonHata
        sonHata.visibility = if (hata.isNullOrEmpty()) View.GONE else View.VISIBLE
        sonHata.text = if (hata.isNullOrEmpty()) "" else "Son hata: $hata"
    }

    private fun tarihMetni(ms: Long): String =
        DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT, Locale.forLanguageTag("tr-TR"))
            .format(Date(ms))

    private fun durum(gorunum: TextView, iyi: Boolean, metin: String) {
        gorunum.text = (if (iyi) "✔ " else "✖ ") + metin
        gorunum.setTextColor(Color.parseColor(if (iyi) YESIL else KIRMIZI))
    }

    private fun bildir(metin: String) = Toast.makeText(this, metin, Toast.LENGTH_LONG).show()

    private fun dp(deger: Int): Int =
        TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            deger.toFloat(),
            resources.displayMetrics,
        ).toInt()

    private fun arayuzuKur(): View {
        val kok = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val bosluk = dp(16)
            setPadding(bosluk, bosluk, bosluk, bosluk)
            setOnApplyWindowInsetsListener { gorunum, insets ->
                // targetSdk 35: içerik sistem çubuklarının altına uzanır, kenar boşlukları elle eklenir.
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    val cubuk = insets.getInsets(WindowInsets.Type.systemBars())
                    gorunum.setPadding(
                        bosluk + cubuk.left,
                        bosluk + cubuk.top,
                        bosluk + cubuk.right,
                        bosluk + cubuk.bottom,
                    )
                }
                insets
            }
        }

        kok.addView(baslik("Checkpaper", 26))
        kok.addView(
            aciklama(
                "Seçili uygulamaların (Instagram, X, TikTok, YouTube) kullanım süresini ve açılış " +
                    "sayısını panele gönderir. Başka hiçbir uygulama ya da içerik okunmaz.",
            ),
        )

        kok.addView(bolum("Eşleştirme"))
        eslesmeDurumu = durumGorunumu()
        kok.addView(eslesmeDurumu)
        kok.addView(
            aciklama(
                "Panel › Cihazlar sayfasında “Android yardımcı” türünde bir cihaz oluştur; " +
                    "anahtarı ve Supabase proje adresini buraya yapıştır. Telefon ve tablet için ayrı cihaz oluştur.",
            ),
        )
        sunucuGirdisi = girdi("Supabase proje adresi (https://…supabase.co)").apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
        }
        kok.addView(sunucuGirdisi)
        anahtarGirdisi = girdi("Cihaz anahtarı (ck_…)").apply {
            inputType = InputType.TYPE_CLASS_TEXT or
                InputType.TYPE_TEXT_VARIATION_PASSWORD or
                InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
        }
        kok.addView(anahtarGirdisi)
        kok.addView(dugme("Eşleştir") { eslestir() })
        kaldirDugmesi = dugme("Eşleştirmeyi kaldır") { eslesmeyiKaldir() }
        kok.addView(kaldirDugmesi)

        kok.addView(bolum("Kullanım erişimi"))
        izinDurumu = durumGorunumu()
        kok.addView(izinDurumu)
        kok.addView(dugme("Kullanım erişimini aç") { ayarAc(Settings.ACTION_USAGE_ACCESS_SETTINGS) })

        kok.addView(bolum("Pil kısıtlaması"))
        pilDurumu = durumGorunumu()
        kok.addView(pilDurumu)
        kok.addView(
            aciklama(
                "Samsung: Ayarlar › Pil › Arka plan kullanım sınırları › Hiç uyutulmayacak uygulamalar " +
                    "listesine Checkpaper'ı ekle.",
            ),
        )
        kok.addView(
            dugme("Pil ayarlarını aç") {
                ayarAc(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
            },
        )

        kok.addView(bolum("Eşitleme"))
        esitleDugmesi = dugme("Şimdi eşitle") { esitle(elle = true) }
        kok.addView(esitleDugmesi)
        sonEsitleme = aciklama("")
        kok.addView(sonEsitleme)
        sonHata = aciklama("").apply { setTextColor(Color.parseColor(KIRMIZI)) }
        kok.addView(sonHata)

        return ScrollView(this).apply {
            isFillViewport = true
            addView(kok)
        }
    }

    private fun baslik(metin: String, sp: Int) = TextView(this).apply {
        text = metin
        setTextSize(TypedValue.COMPLEX_UNIT_SP, sp.toFloat())
        setTypeface(typeface, Typeface.BOLD)
        setTextColor(Color.parseColor("#0F172A"))
    }

    private fun bolum(metin: String) = baslik(metin, 18).apply {
        setPadding(0, dp(24), 0, dp(4))
    }

    private fun aciklama(metin: String) = TextView(this).apply {
        text = metin
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
        setTextColor(Color.parseColor("#475569"))
        setPadding(0, dp(4), 0, dp(4))
    }

    private fun durumGorunumu() = TextView(this).apply {
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
        setPadding(0, dp(4), 0, dp(4))
    }

    private fun girdi(ipucu: String) = EditText(this).apply {
        hint = ipucu
        setSingleLine()
        importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO
    }

    private fun dugme(metin: String, tiklama: () -> Unit) = Button(this).apply {
        text = metin
        isAllCaps = false
        setOnClickListener { tiklama() }
    }

    private companion object {
        const val YESIL = "#047857"
        const val KIRMIZI = "#B91C1C"
    }
}
