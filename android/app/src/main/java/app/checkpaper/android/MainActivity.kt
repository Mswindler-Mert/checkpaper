package app.checkpaper.android

import android.app.Activity
import android.content.Intent
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.TextUtils
import android.text.style.ForegroundColorSpan
import android.text.style.RelativeSizeSpan
import android.text.style.StrikethroughSpan
import android.text.style.StyleSpan
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.time.Instant
import java.time.ZoneId
import java.util.Locale
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Ana ekran panosu: masaüstü arkaplanının dikey telefon uyarlaması.
 * Eşleşmişse önbellekteki özetten (`Depo.widgetOzeti`) anında çizer ve arka planda eşitleyip
 * yeniler; eşleşmemişse kısa bir karşılama ve ayarlara geçiş düğmesi gösterir.
 */
class MainActivity : Activity() {
    private lateinit var depo: Depo
    private lateinit var arkaplan: SahneArkaplanGorunumu
    private lateinit var selamMetni: TextView
    private lateinit var saatMetni: SaatMetniGorunumu
    private lateinit var tarihMetni: TextView
    private lateinit var yenileDugmesi: TextView
    private lateinit var icerikKabi: LinearLayout

    private val yenileniyor = AtomicBoolean(false)
    private val saatHandler = Handler(Looper.getMainLooper())
    private val trLocale = Locale.forLanguageTag("tr-TR")

    /** Dakika başına hizalı saat yenileyicisi; aynı zamanda tempo ve "X dk önce" metnini de tazeler. */
    private val saatGuncelleyici = object : Runnable {
        override fun run() {
            if (isFinishing || isDestroyed) return
            saatiGuncelle()
            if (depo.eslesmisMi()) panoyuCiz()
            val kalanMs = 60_000L - (System.currentTimeMillis() % 60_000L) + 50L
            saatHandler.postDelayed(this, kalanMs)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        depo = Depo(this)
        setContentView(arayuzuKur())
    }

    override fun onResume() {
        super.onResume()
        temayiUygula()
        saatiBaslat()
        panoyuCiz()
        if (depo.eslesmisMi()) {
            EsitlemeYonetici.planla(this)
            arkaPlandaYenile()
        }
    }

    override fun onPause() {
        super.onPause()
        saatiDurdur()
    }

    // ------------------------------------------------------------------ Saat ve eşitleme

    private fun saatiBaslat() {
        saatiDurdur()
        saatiGuncelle()
        val kalanMs = 60_000L - (System.currentTimeMillis() % 60_000L) + 50L
        saatHandler.postDelayed(saatGuncelleyici, kalanMs)
    }

    private fun saatiDurdur() {
        saatHandler.removeCallbacks(saatGuncelleyici)
    }

    private fun saatiGuncelle() {
        val simdi = Instant.ofEpochMilli(System.currentTimeMillis()).atZone(ZoneId.systemDefault())
        selamMetni.text = PanoMetni.selam(simdi.hour)
        saatMetni.text = PanoMetni.saatMetni(simdi.hour, simdi.minute)
        tarihMetni.text = PanoMetni.tarihMetni(simdi.toLocalDate())
    }

    private fun temayiUygula() {
        val tema = depo.tema
        arkaplan.temaAyarla(tema)
        selamMetni.setTextColor(tema.vurgu)
        saatMetni.altRenkAyarla(tema.saatAlt)
    }

    /** Ana iş parçacığında ağ çağrısı yapılmaz; sürerken ikinci bir eşitleme başlatılmaz. */
    private fun arkaPlandaYenile() {
        if (!depo.eslesmisMi()) return
        if (!yenileniyor.compareAndSet(false, true)) return
        yenileDugmesiniGuncelle()
        panoyuCiz()
        Thread {
            try {
                EsitlemeYonetici.calistir(applicationContext, arkaPlan = false)
            } finally {
                yenileniyor.set(false)
                runOnUiThread {
                    if (!isFinishing && !isDestroyed) {
                        yenileDugmesiniGuncelle()
                        panoyuCiz()
                    }
                }
            }
        }.start()
    }

    private fun ayarlariAc() {
        startActivity(Intent(this, AyarlarActivity::class.java))
    }

    private fun yenileDugmesiniGuncelle() {
        val eslesmis = depo.eslesmisMi()
        yenileDugmesi.visibility = if (eslesmis) View.VISIBLE else View.GONE
        val mesgul = yenileniyor.get()
        yenileDugmesi.isEnabled = eslesmis && !mesgul
        yenileDugmesi.alpha = if (mesgul) 0.45f else 1f
    }

    // ------------------------------------------------------------------ Arayüz kurulumu

    private fun arayuzuKur(): View {
        val kok = FrameLayout(this)

        // Tam ekran statik arka plan (kenardan kenara sistem çubuklarının arkasında da çizilir).
        arkaplan = SahneArkaplanGorunumu(this)
        kok.addView(
            arkaplan,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT,
            ),
        )

        val plan = yerlesimPlani()
        val sutun = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(plan.yatayBoslukDp), dp(12), dp(plan.yatayBoslukDp), dp(28))
        }

        // Üst satır: selam + sağ üstte yenile (⟳) ve ayarlar (⚙) düğmeleri
        val ustSatir = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        selamMetni = TextView(this).apply {
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            letterSpacing = 0.03f
        }
        ustSatir.addView(
            selamMetni,
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f),
        )
        yenileDugmesi = ustSimgeDugmesi("⟳", "Yenile") { arkaPlandaYenile() }
        ustSatir.addView(
            yenileDugmesi,
            LinearLayout.LayoutParams(dp(40), dp(40)).apply { marginEnd = dp(8) },
        )
        val ayarDugmesi = ustSimgeDugmesi("⚙", "Ayarlar") { ayarlariAc() }
        ustSatir.addView(ayarDugmesi, LinearLayout.LayoutParams(dp(40), dp(40)))
        sutun.addView(ustSatir)

        // Büyük ince saat ve tarih
        saatMetni = SaatMetniGorunumu(this).apply {
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 64f)
            typeface = Typeface.create("sans-serif-thin", Typeface.NORMAL)
            letterSpacing = -0.04f
            includeFontPadding = false
            fontFeatureSettings = "tnum"
        }
        sutun.addView(
            saatMetni,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(2) },
        )

        tarihMetni = TextView(this).apply {
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            typeface = Typeface.create("sans-serif-light", Typeface.NORMAL)
            setTextColor(0xFFC4C8D8.toInt())
        }
        sutun.addView(
            tarihMetni,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply {
                topMargin = dp(2)
                bottomMargin = dp(16)
            },
        )

        icerikKabi = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        sutun.addView(
            icerikKabi,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ),
        )

        val kaydirici = ScrollView(this).apply {
            isFillViewport = true
            // Sistem çubuğu boşlukları ScrollView'a verilir: içerik saat/gezinme çubuğuna girmez,
            // arka plan ise kenardan kenara tüm ekranı doldurmaya devam eder.
            clipToPadding = true
            setOnApplyWindowInsetsListener { gorunum, insets ->
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    val cubuk = insets.getInsets(
                        WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout(),
                    )
                    gorunum.setPadding(cubuk.left, cubuk.top, cubuk.right, cubuk.bottom)
                }
                insets
            }
            if (plan.ikiSutunluMu) {
                val hedefGenislik = minOf(resources.displayMetrics.widthPixels, dp(plan.maxGenislikDp))
                addView(
                    sutun,
                    FrameLayout.LayoutParams(
                        hedefGenislik,
                        FrameLayout.LayoutParams.WRAP_CONTENT,
                        Gravity.CENTER_HORIZONTAL,
                    ),
                )
            } else {
                addView(sutun)
            }
        }
        kok.addView(
            kaydirici,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT,
            ),
        )
        return kok
    }

    private fun ustSimgeDugmesi(simge: String, aciklama: String, tiklama: () -> Unit): TextView =
        TextView(this).apply {
            text = simge
            contentDescription = aciklama
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 19f)
            setTextColor(Tema.YAZI)
            gravity = Gravity.CENTER
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Tema.CAM)
                setStroke(dp(1), 0x26FFFFFF)
            }
            setOnClickListener { tiklama() }
        }

    // ------------------------------------------------------------------ Pano çizimi

    /** Son çizilen özet: kart/hap dokunuşları manuel tik penceresini bununla açar. */
    private var sonOzet: WidgetOzeti? = null

    /** Hedef manuel işaretlenebiliyorsa görünüme dokununca tik penceresini açar. */
    private fun isaretTiklamasi(gorunum: View, hedefId: String) {
        val ozet = sonOzet ?: return
        val hedef = ozet.isaretHedefleri.firstOrNull { it.hedefId == hedefId } ?: return
        gorunum.isClickable = true
        gorunum.setOnClickListener {
            IsaretPenceresi.ac(this, hedef, ozet.bugun) { panoyuCiz() }
        }
    }

    /** Panoda kartı olmayan (haftalık vb.) işaretlenebilir hedefler için tek dokunuşluk haplar. */
    private fun isaretKutusu(hedefler: List<IsaretHedefi>): View {
        val kutu = camKutu(paddingYatayDp = 14, paddingDikeyDp = 12)
        kutu.addView(
            TextView(this).apply {
                text = "MANUEL İŞARET"
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
                letterSpacing = 0.14f
                setTypeface(typeface, Typeface.BOLD)
                setTextColor(Tema.SOLUK)
            },
        )
        val akis = AkisYerlesimi(this).apply {
            yatayBosluk = dp(8)
            dikeyBosluk = dp(8)
        }
        for (h in hedefler) {
            val ek = h.bugunkuDeger?.let { " · bugün ${Tempo.miktar(it, h.birim)}" }.orEmpty()
            val hap = TextView(this).apply {
                text = "＋ ${h.baslik}$ek"
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
                setTextColor(Tema.YAZI)
                setPadding(dp(12), dp(7), dp(12), dp(7))
                background = GradientDrawable().apply {
                    cornerRadius = dp(14).toFloat()
                    setColor(0x14FFFFFF)
                    setStroke(dp(1), 0x26FFFFFF)
                }
            }
            isaretTiklamasi(hap, h.hedefId)
            akis.addView(hap)
        }
        kutu.addView(
            akis,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(8) },
        )
        return kutu
    }

    private fun panoyuCiz() {
        yenileDugmesiniGuncelle()
        icerikKabi.removeAllViews()

        if (!depo.eslesmisMi()) {
            icerikKabi.addView(karsilamaKarti())
            return
        }

        val hamOzet = WidgetOzeti.jsondan(depo.widgetOzeti)
        if (hamOzet == null) {
            icerikKabi.addView(beklemeKarti())
            return
        }
        val bekleyenler = IsaretKuyrugu.temizleBayatlar(
            IsaretKuyrugu.oku(depo.bekleyenIsaretlerJson),
            hamOzet.bugun,
        )
        val ozet = IsaretKuyrugu.ozeteUygula(hamOzet, bekleyenler)
        sonOzet = ozet

        val simdiMs = System.currentTimeMillis()
        val tema = depo.tema
        val gecen = Tempo.gunIlerlemesi(ozet, simdiMs)
        val plan = yerlesimPlani()

        val odak = Tempo.odak(ozet, simdiMs)
        val renkliKartlar = ozet.kartlar.mapIndexed { i, kart -> kart to Tema.hedefRengi(i) }
        val aciklar = renkliKartlar.filter { !Tempo.tamamMi(it.first) }
        val bitenler = renkliKartlar.filter { Tempo.tamamMi(it.first) }
        val kartIdleri = ozet.kartlar.map { it.hedefId }.toSet()
        val digerleri = ozet.isaretHedefleri.filter { it.hedefId !in kartIdleri }

        if (plan.ikiSutunluMu) {
            val ikiSutun = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                isBaselineAligned = false
            }

            // Sol sütun: Odak + Zincir halkaları + Hedefleri yönet
            val solSutun = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
            if (odak != null) {
                solSutun.addView(odakKarti(odak), kartYerlesim(ustBoslukDp = 0))
            }
            solSutun.addView(
                zincirKutusu(ozet, tema),
                kartYerlesim(ustBoslukDp = if (odak != null) 12 else 0),
            )
            solSutun.addView(hedefleriYonetKarti(tema), kartYerlesim(ustBoslukDp = 12))

            // Sağ sütun: Hedef kartları + Tamamlananlar + Manuel işaret hapları
            val sagSutun = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
            if (ozet.kartlar.isEmpty()) {
                sagSutun.addView(bosHedefKarti(), kartYerlesim(ustBoslukDp = 0))
            } else {
                hedefKartlariniEkle(
                    kap = sagSutun,
                    aciklar = aciklar,
                    gecen = gecen,
                    ciftli = plan.hedefKartlariCiftliMi,
                    ilkUstBoslukDp = 0,
                )
            }
            if (bitenler.isNotEmpty()) {
                sagSutun.addView(
                    tamamlananlarKutusu(bitenler),
                    kartYerlesim(ustBoslukDp = if (sagSutun.childCount > 0) 10 else 0),
                )
            }
            if (digerleri.isNotEmpty()) {
                sagSutun.addView(
                    isaretKutusu(digerleri),
                    kartYerlesim(ustBoslukDp = if (sagSutun.childCount > 0) 10 else 0),
                )
            }

            ikiSutun.addView(
                solSutun,
                LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, plan.solAgirlik),
            )
            ikiSutun.addView(
                sagSutun,
                LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, plan.sagAgirlik).apply {
                    marginStart = dp(plan.sutunArasiBoslukDp)
                },
            )
            icerikKabi.addView(ikiSutun, kartYerlesim(ustBoslukDp = 0))
            icerikKabi.addView(altBilgiSatiri(ozet, simdiMs, bekleyenler.size))
            return
        }

        // Telefon (tek sütun): mevcut dikey düzen birebir korunur.
        if (odak != null) {
            icerikKabi.addView(odakKarti(odak), kartYerlesim(ustBoslukDp = 0))
        }
        icerikKabi.addView(zincirKutusu(ozet, tema), kartYerlesim(ustBoslukDp = if (odak != null) 12 else 0))

        if (ozet.kartlar.isEmpty()) {
            icerikKabi.addView(bosHedefKarti(), kartYerlesim(ustBoslukDp = 12))
        } else {
            hedefKartlariniEkle(
                kap = icerikKabi,
                aciklar = aciklar,
                gecen = gecen,
                ciftli = false,
                ilkUstBoslukDp = 10,
            )
        }

        if (bitenler.isNotEmpty()) {
            icerikKabi.addView(tamamlananlarKutusu(bitenler), kartYerlesim(ustBoslukDp = 10))
        }
        if (digerleri.isNotEmpty()) {
            icerikKabi.addView(isaretKutusu(digerleri), kartYerlesim(ustBoslukDp = 10))
        }
        icerikKabi.addView(hedefleriYonetKarti(tema), kartYerlesim(ustBoslukDp = 12))
        icerikKabi.addView(altBilgiSatiri(ozet, simdiMs, bekleyenler.size))
    }

    private fun hedefKartlariniEkle(
        kap: LinearLayout,
        aciklar: List<Pair<WidgetKarti, Int>>,
        gecen: Double,
        ciftli: Boolean,
        ilkUstBoslukDp: Int,
    ) {
        if (!ciftli || aciklar.size < 2) {
            for ((indeks, oge) in aciklar.withIndex()) {
                val (kart, renk) = oge
                val gorunum = hedefKarti(kart, Tempo.hesapla(kart, gecen), renk)
                isaretTiklamasi(gorunum, kart.hedefId)
                kap.addView(gorunum, kartYerlesim(ustBoslukDp = if (indeks == 0) ilkUstBoslukDp else 10))
            }
            return
        }

        val satirlar = PanoYerlesimi.ciftliSatirlar(aciklar)
        for ((satirIndeks, cift) in satirlar.withIndex()) {
            val satir = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                isBaselineAligned = false
            }
            val (ilkKart, ilkRenk) = cift.first
            val ilkGorunum = hedefKarti(ilkKart, Tempo.hesapla(ilkKart, gecen), ilkRenk)
            isaretTiklamasi(ilkGorunum, ilkKart.hedefId)
            satir.addView(
                ilkGorunum,
                LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f),
            )

            val ikinci = cift.second
            val ikinciGorunum: View = if (ikinci != null) {
                val (ikinciKart, ikinciRenk) = ikinci
                hedefKarti(ikinciKart, Tempo.hesapla(ikinciKart, gecen), ikinciRenk).also {
                    isaretTiklamasi(it, ikinciKart.hedefId)
                }
            } else {
                View(this)
            }
            satir.addView(
                ikinciGorunum,
                LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                    marginStart = dp(10)
                },
            )
            kap.addView(satir, kartYerlesim(ustBoslukDp = if (satirIndeks == 0) ilkUstBoslukDp else 10))
        }
    }

    private fun yerlesimPlani(): PanoYerlesimPlani {
        val config = resources.configuration
        return PanoYerlesimi.hesapla(config.screenWidthDp, config.smallestScreenWidthDp)
    }

    private fun karsilamaKarti(): View {
        val tema = depo.tema
        val kart = camKutu(paddingYatayDp = 20, paddingDikeyDp = 20)
        kart.addView(
            TextView(this).apply {
                text = "Checkpaper'a hoş geldin"
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 20f)
                setTypeface(null, Typeface.BOLD)
                setTextColor(Tema.YAZI)
            },
        )
        kart.addView(
            TextView(this).apply {
                text = "Günlük hedeflerini, tempo durumunu ve zincirini burada takip etmek için cihazını " +
                    "paneldeki anahtarla eşleştir."
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
                setTextColor(Tema.SOLUK)
                setLineSpacing(0f, 1.3f)
                setPadding(0, dp(8), 0, dp(16))
            },
        )
        kart.addView(
            Button(this).apply {
                text = "Ayarları aç / Eşleştir"
                isAllCaps = false
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
                setTypeface(null, Typeface.BOLD)
                setTextColor(0xFF0A0B1A.toInt())
                background = GradientDrawable().apply {
                    cornerRadius = dp(14).toFloat()
                    setColor(tema.vurgu)
                }
                val y = dp(12)
                setPadding(dp(18), y, dp(18), y)
                minimumHeight = dp(46)
                setOnClickListener { ayarlariAc() }
            },
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ),
        )
        kart.addView(
            TextView(this).apply {
                text = "Paneli aç ↗"
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
                setTextColor(tema.vurgu)
                gravity = Gravity.CENTER
                setPadding(dp(8), dp(12), dp(8), dp(2))
                isClickable = true
                setOnClickListener { AyarlarActivity.paneliAc(this@MainActivity) }
            },
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(4) },
        )
        return kart
    }

    private fun beklemeKarti(): View {
        val kart = camKutu(paddingYatayDp = 18, paddingDikeyDp = 18)
        kart.addView(
            TextView(this).apply {
                text = "Veri bekleniyor…"
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
                setTextColor(Tema.YAZI)
            },
        )
        val durum = depo.widgetDurumu
        if (!durum.isNullOrEmpty()) {
            kart.addView(
                TextView(this).apply {
                    text = durum
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
                    setTextColor(0xFFFDBA74.toInt())
                    setPadding(0, dp(6), 0, 0)
                },
            )
        }
        return kart
    }

    private fun bosHedefKarti(): View {
        val kart = camKutu(paddingYatayDp = 16, paddingDikeyDp = 16)
        kart.addView(
            TextView(this).apply {
                text = "Bugün için görünen günlük hedef yok."
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
                setTextColor(Tema.SOLUK)
            },
        )
        return kart
    }

    /** Sol renkli dikey çizgili "ŞİMDİ / DİKKAT / BUGÜN" kartı. */
    private fun odakKarti(odak: Odak): View {
        val (cizgiUst, cizgiAlt, vurguRenk) = when (odak.ton) {
            "yetismez" -> Triple(Tema.KIRMIZI, 0xFFE11D48.toInt(), 0xFFFCA5A5.toInt())
            "geride" -> Triple(Tema.TURUNCU, 0xFFF43F5E.toInt(), 0xFFFDBA74.toInt())
            else -> Triple(Tema.YESIL, 0xFF22D3EE.toInt(), 0xFF6EE7B7.toInt())
        }

        val kart = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            background = camArkaPlan(resources.displayMetrics.density)
            setPadding(dp(14), dp(14), dp(16), dp(14))
        }

        val cizgi = View(this).apply {
            minimumHeight = dp(38)
            background = GradientDrawable(
                GradientDrawable.Orientation.TOP_BOTTOM,
                intArrayOf(cizgiUst, cizgiAlt),
            ).apply {
                cornerRadius = dp(4).toFloat()
            }
        }
        kart.addView(
            cizgi,
            LinearLayout.LayoutParams(dp(4), LinearLayout.LayoutParams.MATCH_PARENT).apply {
                marginEnd = dp(12)
            },
        )

        val metinAlani = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        metinAlani.addView(
            TextView(this).apply {
                text = PanoMetni.odakEtiketi(odak.ton)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
                setTypeface(null, Typeface.BOLD)
                letterSpacing = 0.16f
                setTextColor(vurguRenk)
            },
        )

        val cumle = SpannableStringBuilder().apply {
            append(odak.on)
            val bas = length
            append(odak.vurgu)
            val bit = length
            setSpan(StyleSpan(Typeface.BOLD), bas, bit, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            setSpan(ForegroundColorSpan(vurguRenk), bas, bit, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            append(odak.son)
        }
        metinAlani.addView(
            TextView(this).apply {
                text = cumle
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
                setTextColor(Tema.YAZI)
                setLineSpacing(0f, 1.25f)
                setPadding(0, dp(4), 0, 0)
            },
        )
        kart.addView(
            metinAlani,
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f),
        )
        return kart
    }

    /** Üstte unvan rozeti, ortada iç içe halkalar + zincir sayısı, altta kalkan bilgisi. */
    private fun zincirKutusu(ozet: WidgetOzeti, tema: Tema): View {
        val kart = camKutu(paddingYatayDp = 16, paddingDikeyDp = 16)

        // Üst: unvan rozeti
        val unvanStil = PanoMetni.unvanStili(ozet.unvan)
        val unvanRozeti = TextView(this).apply {
            text = ozet.unvan.uppercase(trLocale)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            setTypeface(null, Typeface.BOLD)
            letterSpacing = 0.10f
            setTextColor(unvanStil.yaziRengi)
            setPadding(dp(12), dp(5), dp(12), dp(5))
            background = GradientDrawable(
                GradientDrawable.Orientation.TL_BR,
                intArrayOf(unvanStil.renk1, unvanStil.renk2, unvanStil.renk3),
            ).apply {
                cornerRadius = dp(999).toFloat()
            }
        }
        kart.addView(
            unvanRozeti,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ),
        )

        // Orta: iç içe halkalar ve merkezdeki büyük zincir sayısı + "GÜN"
        val halkaAlani = FrameLayout(this)
        val halkalarGorunumu = ZincirHalkalariGorunumu(this).apply {
            halkalariAyarla(
                ozet.kartlar.mapIndexed { i, k ->
                    HalkaVerisi(Tema.hedefRengi(i), PanoMetni.halkaOrani(k).toFloat())
                },
            )
        }
        val halkaBoyutu = dp(212)
        halkaAlani.addView(
            halkalarGorunumu,
            FrameLayout.LayoutParams(halkaBoyutu, halkaBoyutu, Gravity.CENTER),
        )

        val merkez = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
        }
        merkez.addView(
            TextView(this).apply {
                text = ozet.zincir.toString()
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 44f)
                typeface = Typeface.create("sans-serif-thin", Typeface.NORMAL)
                letterSpacing = -0.03f
                includeFontPadding = false
                setTextColor(Tema.YAZI)
            },
        )
        merkez.addView(
            TextView(this).apply {
                text = "GÜN"
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
                setTypeface(null, Typeface.BOLD)
                letterSpacing = 0.16f
                setTextColor(tema.vurgu)
                setPadding(0, dp(2), 0, 0)
            },
        )
        halkaAlani.addView(
            merkez,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER,
            ),
        )
        kart.addView(
            halkaAlani,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply {
                topMargin = dp(10)
                bottomMargin = dp(10)
            },
        )

        // Alt: kalkan hakkı + varsa "Kalkan kullanıldı" notu
        val altSatir = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        altSatir.addView(
            TextView(this).apply {
                text = "🛡 ${ozet.hak}/2 kalkan"
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
                setTextColor(0xFFB4B9CC.toInt())
            },
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f),
        )
        if (ozet.kalkanKullanildi) {
            altSatir.addView(
                TextView(this).apply {
                    text = "Kalkan kullanıldı"
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
                    setTextColor(Tema.KALKAN)
                    setPadding(dp(10), dp(4), dp(10), dp(4))
                    background = GradientDrawable().apply {
                        cornerRadius = dp(999).toFloat()
                        setColor(0x2438BDF8)
                    }
                },
            )
        }
        kart.addView(altSatir)
        return kart
    }

    /** Açık bir günlük hedefin cam kutusu: başlık + tempo hapı, büyük rakam, parlayan ilerleme rayı. */
    private fun hedefKarti(kart: WidgetKarti, tempo: TempoSonucu, renk: Int): View {
        val kutu = camKutu(paddingYatayDp = 16, paddingDikeyDp = 14)

        // Üst: renkli nokta + BÜYÜK HARF başlık + sağda tempo hapı
        val ust = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val nokta = View(this).apply {
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(renk)
            }
        }
        ust.addView(
            nokta,
            LinearLayout.LayoutParams(dp(8), dp(8)).apply { marginEnd = dp(8) },
        )
        ust.addView(
            TextView(this).apply {
                text = kart.baslik.uppercase(trLocale)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
                setTypeface(null, Typeface.BOLD)
                letterSpacing = 0.12f
                setTextColor(Tema.SOLUK)
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
            },
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                marginEnd = dp(8)
            },
        )

        val (hapZemin, hapYazi) = when (tempo.durum) {
            TempoDurumu.YOLUNDA -> 0x2634D399 to 0xFF6EE7B7.toInt()
            TempoDurumu.GERIDE -> 0x29FB923C to 0xFFFDBA74.toInt()
            TempoDurumu.YETISMEZ -> 0x29F87171 to 0xFFFCA5A5.toInt()
        }
        ust.addView(
            TextView(this).apply {
                text = Tempo.etiket(tempo.durum, kart.yon)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
                setTypeface(null, Typeface.BOLD)
                setTextColor(hapYazi)
                setPadding(dp(10), dp(4), dp(10), dp(4))
                background = GradientDrawable().apply {
                    cornerRadius = dp(999).toFloat()
                    setColor(hapZemin)
                }
            },
        )
        kutu.addView(ust)

        // Orta: büyük rakam + küçük birim / kalan özeti
        val rakam = PanoMetni.kartAnaRakam(kart)
        val rakamMetni = SpannableStringBuilder().apply {
            append(rakam.buyuk)
            append("  ")
            val altBas = length
            append(rakam.alt)
            setSpan(RelativeSizeSpan(0.46f), altBas, length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            setSpan(ForegroundColorSpan(0xFF8A90A6.toInt()), altBas, length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        }
        kutu.addView(
            TextView(this).apply {
                text = rakamMetni
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 28f)
                typeface = Typeface.create("sans-serif-light", Typeface.NORMAL)
                letterSpacing = -0.02f
                setTextColor(Tema.YAZI)
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
                fontFeatureSettings = "tnum"
            },
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(6) },
        )

        // Alt: parlayan ilerleme rayı + beklenen tempo çizgisi
        val isaret = if (PanoMetni.isaretGosterilsinMi(kart, tempo.beklenenOran)) {
            tempo.beklenenOran?.toFloat()
        } else {
            null
        }
        val ray = IlerlemeRayiGorunumu(this).apply {
            ayarla(
                oran = PanoMetni.rayOrani(kart).toFloat(),
                renk = renk,
                asim = PanoMetni.asimMi(kart),
                beklenenOran = isaret,
            )
        }
        kutu.addView(
            ray,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(6) },
        )
        return kutu
    }

    /** Tamamlanan hedefler küçük, üstü çizili haplar halinde toplanır. */
    private fun tamamlananlarKutusu(bitenler: List<Pair<WidgetKarti, Int>>): View {
        val kutu = camKutu(paddingYatayDp = 12, paddingDikeyDp = 12)
        val akis = AkisYerlesimi(this).apply {
            yatayBosluk = dp(8)
            dikeyBosluk = dp(8)
        }
        for ((kart, renk) in bitenler) {
            val bronz = kart.sonuc == "bronz"
            val hapMetni = SpannableStringBuilder().apply {
                append("✓ ")
                setSpan(ForegroundColorSpan(renk), 0, 2, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                setSpan(StyleSpan(Typeface.BOLD), 0, 2, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)

                val cizgiBas = length
                val degerBit = cizgiBas + PanoMetni.hapDegeri(kart).length
                append(PanoMetni.tamamlananHapMetni(kart))
                setSpan(ForegroundColorSpan(0xFFE5E7F0.toInt()), cizgiBas, degerBit, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                setSpan(StyleSpan(Typeface.BOLD), cizgiBas, degerBit, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                if (degerBit < length) {
                    setSpan(ForegroundColorSpan(Tema.SOLUK), degerBit, length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                }
                setSpan(StrikethroughSpan(), cizgiBas, length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            }
            val hap = TextView(this).apply {
                text = hapMetni
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
                setPadding(dp(11), dp(6), dp(11), dp(6))
                background = GradientDrawable().apply {
                    cornerRadius = dp(14).toFloat()
                    setColor(if (bronz) 0x1AD08A54 else 0x1434D399)
                    setStroke(dp(1), if (bronz) 0x4DD08A54 else 0x3834D399)
                }
            }
            isaretTiklamasi(hap, kart.hedefId)
            akis.addView(hap)
        }
        kutu.addView(
            akis,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            ),
        )
        return kutu
    }

    /** Web panelini açan cam kutu satırı: hedef ekleme, eşik değiştirme ve silme. */
    private fun hedefleriYonetKarti(tema: Tema): View {
        val satir = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = camArkaPlan(resources.displayMetrics.density)
            setPadding(dp(16), dp(14), dp(16), dp(14))
            isClickable = true
            setOnClickListener { AyarlarActivity.paneliAc(this@MainActivity) }
        }
        val metinler = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        metinler.addView(
            TextView(this).apply {
                text = "Hedefleri yönet"
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
                setTypeface(null, Typeface.BOLD)
                setTextColor(Tema.YAZI)
            },
        )
        metinler.addView(
            TextView(this).apply {
                text = "Hedef ekle, eşikleri değiştir, sil"
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
                setTextColor(Tema.SOLUK)
                setPadding(0, dp(2), 0, 0)
            },
        )
        satir.addView(
            metinler,
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                marginEnd = dp(12)
            },
        )
        satir.addView(
            TextView(this).apply {
                text = "↗"
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f)
                setTypeface(null, Typeface.BOLD)
                setTextColor(tema.vurgu)
            },
        )
        return satir
    }

    private fun altBilgiSatiri(ozet: WidgetOzeti, simdiMs: Long, bekleyenSayisi: Int): View {
        val kap = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(4), dp(14), dp(4), dp(4))
        }
        val sure = PanoMetni.gecenSureMetni(ozet.hesapMs, simdiMs)
        kap.addView(
            TextView(this).apply {
                text = if (yenileniyor.get()) "$sure · Güncelleniyor…" else sure
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
                setTextColor(Tema.SOLUK)
            },
        )
        val kuyrukNotu = IsaretKuyrugu.durumMetni(bekleyenSayisi)
        if (kuyrukNotu != null) {
            kap.addView(
                TextView(this).apply {
                    text = kuyrukNotu
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
                    setTextColor(Tema.KALKAN)
                    setPadding(0, dp(3), 0, 0)
                },
            )
        }
        val durumNotu = depo.widgetDurumu
        if (!durumNotu.isNullOrEmpty()) {
            kap.addView(
                TextView(this).apply {
                    text = durumNotu
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
                    setTextColor(0xFFFDBA74.toInt())
                    setPadding(0, dp(3), 0, 0)
                },
            )
        }
        return kap
    }

    // ------------------------------------------------------------------ Yardımcılar

    private fun camKutu(paddingYatayDp: Int, paddingDikeyDp: Int): LinearLayout =
        LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = camArkaPlan(resources.displayMetrics.density)
            setPadding(dp(paddingYatayDp), dp(paddingDikeyDp), dp(paddingYatayDp), dp(paddingDikeyDp))
        }

    private fun kartYerlesim(ustBoslukDp: Int): LinearLayout.LayoutParams =
        LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT,
        ).apply { topMargin = dp(ustBoslukDp) }

    private fun dp(deger: Int): Int =
        TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            deger.toFloat(),
            resources.displayMetrics,
        ).toInt()
}
