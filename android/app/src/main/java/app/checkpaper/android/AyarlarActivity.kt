package app.checkpaper.android

import android.Manifest
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView
import android.widget.Toast
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import java.text.DateFormat
import java.util.Date
import java.util.Locale

/**
 * Ayarlar, eşleştirme, izinler, tema ve akıllı bildirim tercihleri.
 * İş mantığı `Esitleyici` ve `OturumToplayici`dadır; burada yalnızca kullanıcı etkileşimi ve
 * sistem izin akışları yönetilir.
 */
class AyarlarActivity : Activity() {
    private lateinit var depo: Depo

    private lateinit var kaydirici: ScrollView
    private lateinit var eslesmeDurumu: TextView
    private lateinit var sunucuGirdisi: EditText
    private lateinit var anahtarGirdisi: EditText
    private lateinit var panelGirdisi: EditText
    private lateinit var kaldirDugmesi: Button
    private lateinit var anahtarDegistirDugmesi: Button
    private lateinit var eslesmeFormu: LinearLayout
    private lateinit var izinDurumu: TextView
    private lateinit var pilDurumu: TextView
    private lateinit var esitleDugmesi: Button
    private lateinit var sonEsitleme: TextView
    private lateinit var sonHata: TextView
    private lateinit var saglikAnahtari: Switch
    private lateinit var saglikIzinDurumu: TextView
    private lateinit var saglikNotu: TextView
    private lateinit var saglikIzinDugmesi: Button
    private lateinit var arkaPlanIzinDugmesi: Button
    private lateinit var bildirimDurumu: TextView
    private lateinit var bildirimNotu: TextView
    private lateinit var bildirimDugmesi: Button
    private lateinit var akilliBildirimAnahtari: Switch
    private lateinit var gorevHatirlatmaAnahtari: Switch

    /** Tema kartları: seçili temaya göre kenarlık ve onay işareti güncellenir. */
    private val temaKartlari = LinkedHashMap<Tema, Pair<LinearLayout, TextView>>()

    /** Health Connect izin durumu (IPC olduğundan arka planda okunur, burada önbelleklenir). */
    @Volatile
    private var saglikIzinleri: Set<String>? = null

    @Volatile
    private var saglikKullanilabilir = false

    /** Son izin isteği: ne istendi, ne zaman başladı (sistem penceresi hiç açılmadan döndü mü anlamak için). */
    private var saglikIstenen: Set<String> = emptySet()
    private var saglikIstekMs = 0L

    /** İzin akışından kalan kısa yönlendirme notu (sağlık bölümünde gösterilir). */
    private var saglikIzinNotu: String? = null

    /** Eşleşmiş cihazda "Anahtarı değiştir" ile açılan eşleştirme formu görünür mü. */
    private var eslesmeFormuAcik = false

    /** Anahtarı programatik güncellerken dinleyicinin tetiklenmemesi için. */
    private var anahtarGuncelleniyor = false

    @Volatile
    private var esitleniyor = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        depo = Depo(this)
        setContentView(arayuzuKur())
        temayiUygula()
    }

    override fun onResume() {
        super.onResume()
        if (depo.eslesmisMi()) {
            EsitlemeYonetici.planla(this)
            // Uygulama açılışında otomatik eşitleme (30 sn içinde tekrar denenmez).
            val sonDeneme = depo.sonDenemeMs
            if (System.currentTimeMillis() - sonDeneme > 30_000L) {
                esitle(elle = false)
            }
        }
        temayiUygula()
        guncelle()
        saglikDurumunuYenile()
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == ISTEK_SAGLIK) {
            saglikIzniSonucu(resultCode, data)
            saglikDurumunuYenile()
            if (depo.saglikGonder) esitle(elle = false)
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        @Suppress("DEPRECATION")
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == ISTEK_BILDIRIM) {
            guncelle()
            if (Bildirimci.izinVarMi(this)) esitle(elle = false)
        }
    }

    // ------------------------------------------------------------------ Eylemler

    private fun temaSec(secilen: Tema) {
        if (depo.tema == secilen) return
        depo.tema = secilen
        // Widget da seçili temayı kullandığından hemen yeniden çizdirilir.
        WidgetGoruntusu.hepsiniCiz(this)
        temayiUygula()
        anahtarRenkleri(saglikAnahtari)
        anahtarRenkleri(akilliBildirimAnahtari)
        anahtarRenkleri(gorevHatirlatmaAnahtari)
        guncelle()
    }

    private fun panelAdresiniKaydet() {
        val adres = Eslestirme.panelAdresiniNormallestir(panelGirdisi.text.toString())
        if (adres == null) {
            bildir("Geçerli bir https adresi gir")
            return
        }
        depo.panelAdresi = adres
        panelGirdisi.setText(adres)
        bildir("Panel adresi kaydedildi")
    }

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
        eslesmeFormuAcik = false
        EsitlemeYonetici.planla(this)
        guncelle()
        esitle(elle = true)
    }

    private fun eslesmeyiKaldir() {
        EsitlemeYonetici.planiKaldir(this)
        depo.eslesmeyiKaldir()
        eslesmeFormuAcik = false
        guncelle()
    }

    private fun esitle(elle: Boolean) {
        if (esitleniyor || !depo.eslesmisMi()) return
        esitleniyor = true
        guncelle()
        Thread {
            val sonuc = EsitlemeYonetici.calistir(applicationContext, arkaPlan = false)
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

    // ---- Sağlık verisi (Health Connect)

    private fun saglikAnahtariDegisti(acik: Boolean) {
        if (anahtarGuncelleniyor) return
        depo.saglikGonder = acik
        if (acik) {
            if (!saglikKullanilabilir) {
                bildir("Health Connect bu cihazda kullanılamıyor (kurulu değil ya da güncellenmeli)")
            } else if (saglikIzinleri?.containsAll(HealthConnectKaynagi.OKUMA_IZINLERI) != true) {
                saglikIzniIste(HealthConnectKaynagi.OKUMA_IZINLERI)
            } else {
                esitle(elle = false)
            }
        }
        guncelle()
    }

    private fun saglikIzniIste(izinler: Set<String>) {
        saglikIzinNotu = null
        saglikIstenen = izinler
        saglikIstekMs = System.currentTimeMillis()
        try {
            val sozlesme = PermissionController.createRequestPermissionResultContract()
            @Suppress("DEPRECATION")
            startActivityForResult(sozlesme.createIntent(this, izinler), ISTEK_SAGLIK)
        } catch (e: Exception) {
            // Sistem izin ekranı hiç açılamadı: doğrudan Health Connect ayarlarına yönlendir.
            saglikAyarlariniAc("İzin penceresi açılamadı")
        }
    }

    /**
     * Sistem izin ekranından dönüş. Hiçbir istenen izin verilmediyse ve ekran neredeyse hiç görünmeden
     * döndüyse (Health Connect, izin iki kez reddedilince pencereyi artık göstermez) ayarlara yönlendirir.
     * Kullanıcı pencereyi gerçekten görüp reddettiyse zorla ayara götürmez; not düşer ve düğme hazır durur.
     */
    private fun saglikIzniSonucu(resultCode: Int, data: Intent?) {
        val verilen: Set<String> = try {
            PermissionController.createRequestPermissionResultContract().parseResult(resultCode, data)
        } catch (e: Exception) {
            emptySet()
        }
        if (verilen.containsAll(saglikIstenen) && saglikIstenen.isNotEmpty()) {
            saglikIzinNotu = null
            return
        }
        val gecenMs = System.currentTimeMillis() - saglikIstekMs
        if (verilen.isEmpty() && gecenMs < HIZLI_DONUS_MS) {
            saglikAyarlariniAc("İzin penceresi açılmadı")
        } else {
            saglikIzinNotu = "İzin verilmedi. İstersen Health Connect ayarlarından Checkpaper'a izin verebilirsin."
        }
    }

    /** Health Connect ayarları; bulunamazsa sırayla Android 14+ ana ekranı ve uygulama bilgisi. */
    private fun saglikAyarlariniAc(neden: String? = null) {
        val eylemler = listOf(
            HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS,
            "android.health.connect.action.HEALTH_HOME_SETTINGS",
        )
        var acildi = false
        for (eylem in eylemler) {
            try {
                startActivity(Intent(eylem))
                acildi = true
                break
            } catch (e: Exception) {
                // sıradaki eylemi dene
            }
        }
        if (!acildi) {
            try {
                startActivity(
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")),
                )
            } catch (e: Exception) {
                bildir("Health Connect ayarları açılamadı")
                return
            }
        }
        saglikIzinNotu = (neden?.let { "$it; " }.orEmpty()) +
            "Health Connect ayarlarında Checkpaper › Adımlar ve Uyku izinlerini aç."
    }

    private fun saglikDurumunuYenile() {
        Thread {
            val kullanilabilir = try {
                HealthConnectKaynagi.kullanilabilirMi(this)
            } catch (e: Exception) {
                false
            }
            val izinler = if (kullanilabilir) HealthConnectKaynagi.verilenIzinler(this) else null
            saglikKullanilabilir = kullanilabilir
            saglikIzinleri = izinler
            runOnUiThread { if (!isFinishing && !isDestroyed) guncelle() }
        }.start()
    }

    private fun bildirimIzniIste() {
        val izinGerekli = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        if (izinGerekli && !(depo.bildirimIstendi && !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS))) {
            depo.bildirimIstendi = true
            @Suppress("DEPRECATION")
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), ISTEK_BILDIRIM)
            return
        }
        // İzin verilmiş (kanal/uygulama bazlı ayar için) ya da kalıcı reddedilmiş: sistem bildirim ayarları.
        ayarAc(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
    }

    private fun ayarAc(vararg eylemler: String) {
        for (eylem in eylemler) {
            try {
                startActivity(Intent(eylem).putExtra(Settings.EXTRA_APP_PACKAGE, packageName))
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

    /** Koyu zemin gradyanını seçili temaya göre günceller. */
    private fun temayiUygula() {
        val t = depo.tema
        kaydirici.background = GradientDrawable(
            GradientDrawable.Orientation.TL_BR,
            intArrayOf(t.zemin1, t.zemin2, t.zemin3),
        )
    }

    private fun guncelle() {
        val seciliTema = depo.tema
        for ((tema, cift) in temaKartlari) {
            val (kart, adMetni) = cift
            val secili = tema == seciliTema
            kart.background = GradientDrawable().apply {
                cornerRadius = dp(14).toFloat()
                setColor(if (secili) 0x26FFFFFF else Tema.CAM)
                setStroke(dp(if (secili) 2 else 1), if (secili) tema.vurgu else Tema.CAM_KENAR)
            }
            adMetni.text = if (secili) "✓ ${tema.ad}" else tema.ad
            adMetni.setTextColor(if (secili) tema.vurgu else Tema.YAZI)
            adMetni.setTypeface(null, if (secili) Typeface.BOLD else Typeface.NORMAL)
        }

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
        // Eşleşmiş cihazda kompakt görünüm: form yalnızca "Anahtarı değiştir" ile açılır; eşleşme yokken hep açık.
        val formGorunur = !eslesmis || eslesmeFormuAcik
        eslesmeFormu.visibility = if (formGorunur) View.VISIBLE else View.GONE
        anahtarDegistirDugmesi.visibility = if (eslesmis) View.VISIBLE else View.GONE
        anahtarDegistirDugmesi.text = if (eslesmeFormuAcik) "Vazgeç" else "Anahtarı değiştir"
        kaldirDugmesi.visibility = if (adres != null) View.VISIBLE else View.GONE
        if (formGorunur && adres != null && sunucuGirdisi.text.isNullOrEmpty()) sunucuGirdisi.setText(adres)

        val izin = KullanimIzni.verilmisMi(this)
        durum(izinDurumu, izin, if (izin) "Kullanım erişimi verildi" else "Kullanım erişimi verilmedi")

        val kisitsiz = PilKisitlamasi.kisitsizMi(this)
        // Zorunlu bir uyarı değil, isteğe bağlı bir seçenek: kısıtlama açıkken kırmızı ✖ gösterilmez.
        pilDurumu.text = if (kisitsiz) {
            "✔ Pil kısıtlaması kapalı (anlık güncelleme)"
        } else {
            "Pil kısıtlaması açık (varsayılan; güncelleme biraz gecikebilir)"
        }
        pilDurumu.setTextColor(if (kisitsiz) Tema.YESIL else Tema.SOLUK)

        esitleDugmesi.isEnabled = eslesmis && !esitleniyor
        esitleDugmesi.text = if (esitleniyor) "Eşitleniyor…" else "Şimdi eşitle"

        val sonBasarili = depo.sonBasariliMs
        sonEsitleme.text = if (sonBasarili > 0L) {
            "Son başarılı eşitleme: ${tarihMetni(sonBasarili)}"
        } else {
            "Henüz başarılı eşitleme yok"
        }

        val izinler = saglikIzinleri
        val saglikIzinli = izinler?.containsAll(HealthConnectKaynagi.OKUMA_IZINLERI) == true
        anahtarGuncelleniyor = true
        saglikAnahtari.isChecked = depo.saglikGonder
        akilliBildirimAnahtari.isChecked = depo.akilliBildirim
        gorevHatirlatmaAnahtari.isChecked = depo.gorevHatirlatma
        anahtarGuncelleniyor = false
        when {
            !saglikKullanilabilir ->
                durum(saglikIzinDurumu, false, "Health Connect bu cihazda yok ya da güncellenmeli")
            saglikIzinli -> durum(saglikIzinDurumu, true, "Adım ve uyku okuma izni verildi")
            else -> durum(saglikIzinDurumu, false, "Adım ve uyku okuma izni verilmedi")
        }
        saglikIzinDugmesi.isEnabled = saglikKullanilabilir && !saglikIzinli
        arkaPlanIzinDugmesi.isEnabled = saglikKullanilabilir && saglikIzinli &&
            izinler?.contains(HealthConnectKaynagi.ARKA_PLAN_IZNI) != true
        arkaPlanIzinDugmesi.text = if (izinler?.contains(HealthConnectKaynagi.ARKA_PLAN_IZNI) == true) {
            "Arka planda okuma izni verildi"
        } else {
            "Arka planda okuma iznini ver (isteğe bağlı)"
        }
        val saglikMetni = StringBuilder()
        if (!depo.saglikGonder) saglikMetni.append("Kapalı: adım ve uyku gönderilmiyor.")
        depo.saglikDurumu?.let { if (saglikMetni.isNotEmpty()) saglikMetni.append('\n'); saglikMetni.append(it) }
        if (depo.saglikSonBasariliMs > 0L) {
            if (saglikMetni.isNotEmpty()) saglikMetni.append('\n')
            saglikMetni.append("Son gönderim: ${tarihMetni(depo.saglikSonBasariliMs)}")
        }
        if (saglikIzinli) saglikIzinNotu = null
        saglikIzinNotu?.let {
            if (saglikMetni.isNotEmpty()) saglikMetni.append('\n')
            saglikMetni.append(it)
        }
        saglikNotu.text = saglikMetni.toString()

        val bildirimIzinli = Bildirimci.izinVarMi(this)
        durum(bildirimDurumu, bildirimIzinli, if (bildirimIzinli) "Bildirim izni verildi" else "Bildirim izni verilmedi")
        bildirimDugmesi.text = if (bildirimIzinli) "Bildirim ayarlarını aç" else "Bildirim izni ver"
        bildirimNotu.text = depo.bildirimDurumu.orEmpty()

        val hata = depo.sonHata
        sonHata.visibility = if (hata.isNullOrEmpty()) View.GONE else View.VISIBLE
        sonHata.text = if (hata.isNullOrEmpty()) "" else "Son hata: $hata"
    }

    private fun tarihMetni(ms: Long): String =
        DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT, Locale.forLanguageTag("tr-TR"))
            .format(Date(ms))

    private fun durum(gorunum: TextView, iyi: Boolean, metin: String) {
        gorunum.text = (if (iyi) "✔ " else "✖ ") + metin
        gorunum.setTextColor(if (iyi) Tema.YESIL else Tema.KIRMIZI)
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
            setPadding(bosluk, bosluk, bosluk, dp(32))
        }

        // Üst çubuk: panoya dönüş düğmesi + başlık
        val ustCubuk = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, 0, 0, dp(8))
        }
        val geriDugmesi = TextView(this).apply {
            text = "←"
            contentDescription = "Geri"
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 20f)
            setTextColor(Tema.YAZI)
            gravity = Gravity.CENTER
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Tema.CAM)
                setStroke(dp(1), Tema.CAM_KENAR)
            }
            setOnClickListener { finish() }
        }
        ustCubuk.addView(
            geriDugmesi,
            LinearLayout.LayoutParams(dp(40), dp(40)).apply { marginEnd = dp(12) },
        )
        ustCubuk.addView(baslik("Ayarlar", 24))
        kok.addView(ustCubuk)

        kok.addView(
            aciklama(
                "Seçili uygulamaların (Instagram, X, TikTok, YouTube) kullanım süresini ve açılış " +
                    "sayısını panele gönderir. Başka hiçbir uygulama ya da içerik okunmaz.",
            ),
        )

        // ---- Tema seçici (2x2 kart ızgarası)
        kok.addView(bolum("Tema"))
        kok.addView(aciklama("Ana ekran panosu ve widget seçili temayı kullanır."))
        kok.addView(temaSeciciKur())

        // ---- Hedef yönetimi (web paneli)
        kok.addView(bolum("Hedef yönetimi"))
        kok.addView(
            aciklama(
                "Hedef ekleme, eşik değiştirme ve silme web panelinde yapılır. Panel adresini bir kez gir; " +
                    "tarayıcıda e-posta ve şifrenle giriş yaparsın. İstersen tarayıcı menüsünden ana ekrana ekleyebilirsin.",
            ),
        )
        panelGirdisi = girdi("https://…pages.dev").apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            depo.panelAdresi?.let { setText(it) }
        }
        kok.addView(panelGirdisi)
        kok.addView(dugme("Kaydet") { panelAdresiniKaydet() })
        kok.addView(dugme("Paneli aç") { paneliAc(this) })

        kok.addView(bolum("Eşleştirme"))
        eslesmeDurumu = durumGorunumu()
        kok.addView(eslesmeDurumu)
        eslesmeFormu = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        eslesmeFormu.addView(
            aciklama(
                "Panel › Cihazlar sayfasında “Android yardımcı” türünde bir cihaz oluştur; " +
                    "anahtarı ve Supabase proje adresini buraya yapıştır. Telefon ve tablet için ayrı cihaz oluştur.",
            ),
        )
        sunucuGirdisi = girdi("Supabase proje adresi (https://…supabase.co)").apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
        }
        eslesmeFormu.addView(sunucuGirdisi)
        anahtarGirdisi = girdi("Cihaz anahtarı (ck_…)").apply {
            inputType = InputType.TYPE_CLASS_TEXT or
                InputType.TYPE_TEXT_VARIATION_PASSWORD or
                InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
        }
        eslesmeFormu.addView(anahtarGirdisi)
        eslesmeFormu.addView(dugme("Eşleştir") { eslestir() })
        kok.addView(eslesmeFormu)
        anahtarDegistirDugmesi = dugme("Anahtarı değiştir") {
            eslesmeFormuAcik = !eslesmeFormuAcik
            guncelle()
        }
        kok.addView(anahtarDegistirDugmesi)
        kaldirDugmesi = dugme("Eşleştirmeyi kaldır") { eslesmeyiKaldir() }
        kok.addView(kaldirDugmesi)

        kok.addView(bolum("Kullanım erişimi"))
        izinDurumu = durumGorunumu()
        kok.addView(izinDurumu)
        kok.addView(dugme("Kullanım erişimini aç") { ayarAc(Settings.ACTION_USAGE_ACCESS_SETTINGS) })

        kok.addView(bolum("Anlık güncelleme (isteğe bağlı)"))
        kok.addView(
            aciklama(
                "Duvar kağıdı ve widget'ın 15 dakikada bir anında güncellenmesini istersen pil kısıtlamasını " +
                    "kapat. Kapatmazsan da hiçbir veri kaybolmaz: sistem eşitlemeyi geciktirebilir, " +
                    "uygulamayı açtığında geri kalanı gönderilir.",
            ),
        )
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

        kok.addView(bolum("Sağlık verisi (adım, uyku)"))
        kok.addView(
            aciklama(
                "Health Connect'ten yalnızca günlük toplam adım ve uyku süresi okunur. Yalnızca telefonda aç; " +
                    "tablette kapalı kalsın (aynı adımlar iki kez sayılmasın).",
            ),
        )
        saglikAnahtari = Switch(this).apply {
            text = "Sağlık verisi gönder"
            setTextColor(Tema.YAZI)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            setPadding(0, dp(8), 0, dp(8))
            isChecked = false
            setOnCheckedChangeListener { _, acik -> saglikAnahtariDegisti(acik) }
        }
        anahtarRenkleri(saglikAnahtari)
        kok.addView(saglikAnahtari)
        saglikIzinDurumu = durumGorunumu()
        kok.addView(saglikIzinDurumu)
        saglikIzinDugmesi = dugme("Sağlık izinlerini ver") { saglikIzniIste(HealthConnectKaynagi.OKUMA_IZINLERI) }
        kok.addView(saglikIzinDugmesi)
        arkaPlanIzinDugmesi = dugme("Arka planda okuma iznini ver (isteğe bağlı)") {
            saglikIzniIste(setOf(HealthConnectKaynagi.ARKA_PLAN_IZNI))
        }
        kok.addView(arkaPlanIzinDugmesi)
        kok.addView(dugme("Health Connect ayarlarını aç") { saglikAyarlariniAc() })
        saglikNotu = aciklama("")
        kok.addView(saglikNotu)

        kok.addView(bolum("Limit bildirimleri"))
        kok.addView(
            aciklama(
                "Sosyal medya gibi üst sınırlı hedefler limitin %80'ine ulaşınca ve aşılınca, hedef ve eşik " +
                    "başına günde en çok bir kez bildirim gelir.",
            ),
        )
        bildirimDurumu = durumGorunumu()
        kok.addView(bildirimDurumu)
        bildirimDugmesi = dugme("Bildirim izni ver") { bildirimIzniIste() }
        kok.addView(bildirimDugmesi)
        bildirimNotu = aciklama("")
        kok.addView(bildirimNotu)

        // ---- Akıllı bildirimler (akşam hatırlatması + gün sonu özeti)
        kok.addView(bolum("Akıllı bildirimler"))
        kok.addView(
            aciklama(
                "Akşam 20:00 civarı geride olduğun hedef için bir hatırlatma, gün bitimine doğru zincir " +
                    "özeti. Günde en çok birer kez.",
            ),
        )
        akilliBildirimAnahtari = Switch(this).apply {
            text = "Akşam hatırlatması ve gün sonu özeti"
            setTextColor(Tema.YAZI)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            setPadding(0, dp(8), 0, dp(8))
            isChecked = depo.akilliBildirim
            setOnCheckedChangeListener { _, acik ->
                if (!anahtarGuncelleniyor) depo.akilliBildirim = acik
            }
        }
        anahtarRenkleri(akilliBildirimAnahtari)
        kok.addView(akilliBildirimAnahtari)

        // ---- Görev hatırlatmaları (sabah özeti + son tarih yaklaşınca)
        kok.addView(bolum("Görev hatırlatmaları"))
        kok.addView(
            aciklama(
                "Sabah 09:00-12:00 arasında açık görev özeti ve son tarihe 24 saat ile 3 saat kala hatırlatma.",
            ),
        )
        gorevHatirlatmaAnahtari = Switch(this).apply {
            text = "Görev hatırlatmaları"
            setTextColor(Tema.YAZI)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            setPadding(0, dp(8), 0, dp(8))
            isChecked = depo.gorevHatirlatma
            setOnCheckedChangeListener { _, acik ->
                if (!anahtarGuncelleniyor) depo.gorevHatirlatma = acik
            }
        }
        anahtarRenkleri(gorevHatirlatmaAnahtari)
        kok.addView(gorevHatirlatmaAnahtari)

        kok.addView(bolum("Eşitleme"))
        esitleDugmesi = dugme("Şimdi eşitle") { esitle(elle = true) }
        kok.addView(esitleDugmesi)
        sonEsitleme = aciklama("")
        kok.addView(sonEsitleme)
        sonHata = aciklama("").apply { setTextColor(Tema.KIRMIZI) }
        kok.addView(sonHata)

        kaydirici = ScrollView(this).apply {
            isFillViewport = true
            // Sistem çubuğu boşlukları ScrollView'a verilir (içeriğe değil): padding alanı kırpıldığından
            // kaydırılan içerik üstte saat/pil çubuğunun, altta gezinme çubuğunun altına girmez.
            clipToPadding = true
            setOnApplyWindowInsetsListener { gorunum, insets ->
                // targetSdk 35 (Android 15): pencere kenardan kenara çizilir, boşluklar elle eklenir.
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    val cubuk = insets.getInsets(
                        WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout(),
                    )
                    gorunum.setPadding(cubuk.left, cubuk.top, cubuk.right, cubuk.bottom)
                }
                insets
            }
            addView(kok)
        }
        return kaydirici
    }

    /** Dört tema için iki satırlık seçilebilir önizleme kartları. */
    private fun temaSeciciKur(): LinearLayout {
        val kap = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(0, dp(6), 0, dp(4))
        }
        val satirlar = Tema.entries.chunked(2)
        for ((satirIdx, grup) in satirlar.withIndex()) {
            val satir = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
            }
            for ((sutunIdx, tema) in grup.withIndex()) {
                val kart = LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    setPadding(dp(12), dp(10), dp(12), dp(10))
                    setOnClickListener { temaSec(tema) }
                }
                // Küçük renk önizlemesi: temanın zemin geçişi + üç vurgu noktası
                val onizleme = LinearLayout(this).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER_VERTICAL
                    setPadding(dp(8), 0, dp(8), 0)
                    background = GradientDrawable(
                        GradientDrawable.Orientation.TL_BR,
                        intArrayOf(tema.zemin1, tema.zemin2, tema.zemin3),
                    ).apply {
                        cornerRadius = dp(8).toFloat()
                        setStroke(dp(1), 0x26FFFFFF)
                    }
                }
                val noktalar = intArrayOf(
                    (tema.isik1 and 0x00FFFFFF) or 0xFF000000.toInt(),
                    tema.vurgu,
                    (tema.isik2 and 0x00FFFFFF) or 0xFF000000.toInt(),
                )
                for (renk in noktalar) {
                    val nokta = View(this).apply {
                        background = GradientDrawable().apply {
                            shape = GradientDrawable.OVAL
                            setColor(renk)
                        }
                    }
                    onizleme.addView(
                        nokta,
                        LinearLayout.LayoutParams(dp(12), dp(12)).apply { marginEnd = dp(6) },
                    )
                }
                kart.addView(
                    onizleme,
                    LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(30)),
                )
                val adMetni = TextView(this).apply {
                    text = tema.ad
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
                    setTextColor(Tema.YAZI)
                    setPadding(0, dp(8), 0, 0)
                }
                kart.addView(adMetni)
                temaKartlari[tema] = kart to adMetni

                val lp = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                    if (sutunIdx == 0) marginEnd = dp(8)
                }
                satir.addView(kart, lp)
            }
            val satirLp = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply {
                if (satirIdx > 0) topMargin = dp(8)
            }
            kap.addView(satir, satirLp)
        }
        return kap
    }

    private fun baslik(metin: String, sp: Int) = TextView(this).apply {
        text = metin
        setTextSize(TypedValue.COMPLEX_UNIT_SP, sp.toFloat())
        setTypeface(typeface, Typeface.BOLD)
        setTextColor(Tema.YAZI)
    }

    private fun bolum(metin: String) = baslik(metin, 18).apply {
        setPadding(0, dp(24), 0, dp(4))
    }

    private fun aciklama(metin: String) = TextView(this).apply {
        text = metin
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
        setTextColor(Tema.SOLUK)
        setPadding(0, dp(4), 0, dp(4))
    }

    private fun durumGorunumu() = TextView(this).apply {
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
        setPadding(0, dp(4), 0, dp(4))
    }

    private fun girdi(ipucu: String) = EditText(this).apply {
        hint = ipucu
        setTextColor(Tema.YAZI)
        setHintTextColor(Tema.SOLUK)
        setSingleLine()
        importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO
        val p = dp(12)
        setPadding(p, p, p, p)
        background = GradientDrawable().apply {
            cornerRadius = dp(12).toFloat()
            setColor(Tema.CAM)
            setStroke(dp(1), 0x2BFFFFFF)
        }
        layoutParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT,
        ).apply {
            topMargin = dp(6)
            bottomMargin = dp(6)
        }
    }

    private fun dugme(metin: String, tiklama: () -> Unit) = Button(this).apply {
        text = metin
        isAllCaps = false
        setTextColor(
            ColorStateList(
                arrayOf(intArrayOf(-android.R.attr.state_enabled), intArrayOf()),
                intArrayOf(0x66EEF0F6, Tema.YAZI),
            ),
        )
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
        background = GradientDrawable().apply {
            cornerRadius = dp(12).toFloat()
            setColor(0x22FFFFFF)
            setStroke(dp(1), 0x2EFFFFFF)
        }
        val y = dp(10)
        val x = dp(16)
        setPadding(x, y, x, y)
        minimumHeight = dp(44)
        layoutParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT,
        ).apply {
            topMargin = dp(6)
            bottomMargin = dp(2)
        }
        setOnClickListener { tiklama() }
    }

    /** Koyu zeminde açık/kapalı durumu belli olsun: açıkken tema vurgusu, kapalıyken gri. */
    private fun anahtarRenkleri(anahtar: Switch) {
        val durumlar = arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf())
        val vurgu = depo.tema.vurgu
        anahtar.thumbTintList = ColorStateList(durumlar, intArrayOf(vurgu, 0xFFB8BCCB.toInt()))
        anahtar.trackTintList = ColorStateList(
            durumlar,
            intArrayOf((vurgu and 0x00FFFFFF) or 0x80000000.toInt(), 0x59FFFFFF),
        )
    }

    companion object {
        /** İzin penceresi bu süreden kısa sürede sonuçla döndüyse hiç gösterilmemiş sayılır. */
        private const val HIZLI_DONUS_MS = 1_500L
        private const val ISTEK_SAGLIK = 4101
        private const val ISTEK_BILDIRIM = 4102

        /**
         * Kayıtlı web paneli adresini tarayıcıda açar. Adres yoksa kullanıcıyı uyarır ve başka bir
         * etkinlikten çağrıldıysa Ayarlar'ı açar.
         */
        fun paneliAc(etkinlik: Activity) {
            val adres = Depo(etkinlik).panelAdresi
            if (adres.isNullOrEmpty()) {
                Toast.makeText(etkinlik, "Önce ayarlardan panel adresini gir", Toast.LENGTH_LONG).show()
                if (etkinlik !is AyarlarActivity) {
                    etkinlik.startActivity(Intent(etkinlik, AyarlarActivity::class.java))
                }
                return
            }
            try {
                etkinlik.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(adres)))
            } catch (e: ActivityNotFoundException) {
                Toast.makeText(etkinlik, "Tarayıcı bulunamadı", Toast.LENGTH_LONG).show()
            }
        }
    }
}
