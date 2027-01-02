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
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.Locale
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Telefon uygulamasının dört ekranı (Bugün, Plan, Hedefler, Geçmiş) ve alt menüsü.
 * Eşleşmişse önbellekteki özetten (`Depo.widgetOzeti`) anında çizer ve arka planda eşitleyip
 * yeniler; eşleşmemişse kısa bir karşılama ve ayarlara geçiş düğmesi gösterir.
 */
class MainActivity : Activity() {
    private lateinit var depo: Depo
    private lateinit var arkaplan: SahneArkaplanGorunumu
    private lateinit var sehirTabani: SehirTabaniGorunumu
    private lateinit var tarihMetni: TextView
    private lateinit var yenileDugmesi: ImageView
    private lateinit var icerikKabi: LinearLayout
    private lateinit var kaydirici: ScrollView
    private lateinit var geriAlKabi: FrameLayout
    private lateinit var menuKabi: FrameLayout

    private var sekme = Sekme.BUGUN

    /** Son çizimde biten iş sayısı; artınca yeni pencere bir kez parlar. */
    private var sonBiten = -1

    private val yenileniyor = AtomicBoolean(false)
    private val saatHandler = Handler(Looper.getMainLooper())
    private val trLocale = Locale.forLanguageTag("tr-TR")

    private val tema: Tema get() = depo.tema
    private val parcalar: SehirParcalari get() = SehirParcalari(this, tema)

    /** Dakika başına hizalı yenileyici: gün değişince tarih, tempo ve "X dk önce" metni tazelenir. */
    private val saatGuncelleyici = object : Runnable {
        override fun run() {
            if (isFinishing || isDestroyed) return
            tarihiGuncelle()
            if (depo.eslesmisMi()) panoyuCiz()
            val kalanMs = 60_000L - (System.currentTimeMillis() % 60_000L) + 50L
            saatHandler.postDelayed(this, kalanMs)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        depo = Depo(this)
        depo.sehirTemasiniTanit()
        sekme = Sekme.entries.getOrElse(savedInstanceState?.getInt(SEKME) ?: 0) { Sekme.BUGUN }
        setContentView(arayuzuKur())
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putInt(SEKME, sekme.ordinal)
    }

    override fun onResume() {
        super.onResume()
        arkaplan.temaAyarla(tema)
        sehirTabani.visibility = if (tema == Tema.SEHIR) View.VISIBLE else View.GONE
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
        bekleyeniGonder()
    }

    // ------------------------------------------------------------------ Saat ve eşitleme

    private fun saatiBaslat() {
        saatiDurdur()
        tarihiGuncelle()
        val kalanMs = 60_000L - (System.currentTimeMillis() % 60_000L) + 50L
        saatHandler.postDelayed(saatGuncelleyici, kalanMs)
    }

    private fun saatiDurdur() {
        saatHandler.removeCallbacks(saatGuncelleyici)
    }

    private fun tarihiGuncelle() {
        val simdi = Instant.ofEpochMilli(System.currentTimeMillis()).atZone(ZoneId.systemDefault())
        tarihMetni.text = "${PanoMetni.selam(simdi.hour)}, ${PanoMetni.tarihMetni(simdi.toLocalDate())}"
        tarihMetni.setTextColor(tema.soluk)
    }

    /** Ana iş parçacığında ağ çağrısı yapılmaz; sürerken ikinci bir eşitleme başlatılmaz. */
    private fun arkaPlandaYenile() {
        if (!depo.eslesmisMi()) return
        if (!yenileniyor.compareAndSet(false, true)) return
        panoyuCiz()
        Thread {
            try {
                EsitlemeYonetici.calistir(applicationContext, arkaPlan = false)
            } finally {
                yenileniyor.set(false)
                runOnUiThread {
                    if (!isFinishing && !isDestroyed) panoyuCiz()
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

    // ------------------------------------------------------------------ Tek dokunuş ve geri al

    /** 5 saniyelik "geri al" süresi dolunca sunucuya gidecek işaret. */
    private var bekleyenGonderim: (() -> Unit)? = null
    private val geriAlSuresi = Runnable { bekleyeniGonder() }

    /**
     * Elle işaretlenen hedefi hemen bitmiş gösterir. İşaret önce kuyruğa yazılır (uygulama kapansa da
     * kaybolmaz), 5 saniye sonra gönderilir. "Geri al" eski değeri yazar.
     */
    private fun tekDokunuslaBitir(hedef: IsaretHedefi, tarih: String) {
        bekleyeniGonder()
        val deger = if (hedef.tamEsik > 0) hedef.tamEsik else 1.0
        IsaretKuyrugu.ekle(depo, BekleyenIsaret(hedef.hedefId, tarih, deger, ""), bugun = tarih)
        bekleyenGonderim = { IsaretPenceresi.gonder(this, hedef, tarih, deger, "", sessiz = true) { panoyuCiz() } }
        saatHandler.postDelayed(geriAlSuresi, GERI_AL_MS)
        panoyuCiz()
        WidgetGoruntusu.hepsiniCiz(this)

        geriAlKabi.removeAllViews()
        geriAlKabi.addView(
            parcalar.geriAlCubugu("${hedef.baslik} bitti") {
                saatHandler.removeCallbacks(geriAlSuresi)
                bekleyenGonderim = null
                geriAlKabi.visibility = View.GONE
                // Arka plandaki eşitleme işareti çoktan göndermiş olabilir: eski değer her durumda yazılır.
                IsaretKuyrugu.ekle(
                    depo,
                    BekleyenIsaret(hedef.hedefId, tarih, hedef.bugunkuDeger, hedef.not),
                    bugun = tarih,
                )
                panoyuCiz()
                WidgetGoruntusu.hepsiniCiz(this)
                IsaretPenceresi.gonder(this, hedef, tarih, hedef.bugunkuDeger, hedef.not, sessiz = true) { panoyuCiz() }
            },
        )
        geriAlKabi.visibility = View.VISIBLE
    }

    private fun bekleyeniGonder() {
        saatHandler.removeCallbacks(geriAlSuresi)
        geriAlKabi.visibility = View.GONE
        val gonderim = bekleyenGonderim ?: return
        bekleyenGonderim = null
        gonderim()
    }

    // ------------------------------------------------------------------ Arayüz kurulumu

    private fun arayuzuKur(): View {
        val kok = FrameLayout(this)

        // Tam ekran sabit arka plan (kenardan kenara sistem çubuklarının arkasında da çizilir).
        arkaplan = SahneArkaplanGorunumu(this)
        kok.addView(arkaplan, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))

        val plan = yerlesimPlani()
        val sutun = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(plan.yatayBoslukDp), dp(10), dp(plan.yatayBoslukDp), dp(24))
        }

        // Üst satır: tarih, yenile ve ayarlar
        val ustSatir = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        tarihMetni = TextView(this).apply { setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f) }
        ustSatir.addView(
            tarihMetni,
            LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f),
        )
        yenileDugmesi = ustSimgeDugmesi(R.drawable.simge_yenile, "Yenile") { arkaPlandaYenile() }
        ustSatir.addView(yenileDugmesi, LinearLayout.LayoutParams(dp(48), dp(48)))
        val ayarDugmesi = ustSimgeDugmesi(R.drawable.simge_ayarlar, "Ayarlar") { ayarlariAc() }
        ustSatir.addView(ayarDugmesi, LinearLayout.LayoutParams(dp(48), dp(48)))
        sutun.addView(ustSatir)

        icerikKabi = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        sutun.addView(icerikKabi, kartYerlesim(ustBoslukDp = 4))

        sehirTabani = SehirTabaniGorunumu(this)
        val sayfa = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val sutunGenisligi = if (plan.ikiSutunluMu) {
                minOf(resources.displayMetrics.widthPixels, dp(plan.maxGenislikDp))
            } else {
                LinearLayout.LayoutParams.MATCH_PARENT
            }
            addView(
                sutun,
                LinearLayout.LayoutParams(sutunGenisligi, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                    gravity = Gravity.CENTER_HORIZONTAL
                },
            )
            // Kısa sayfada kalan boşluğu da alır; şehir hep dibe çizilir.
            addView(
                sehirTabani,
                LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    dp(SehirTabaniGorunumu.YUKSEKLIK_DP),
                    1f,
                ),
            )
        }
        kaydirici = ScrollView(this).apply {
            isFillViewport = true
            addView(sayfa)
        }
        geriAlKabi = FrameLayout(this).apply {
            visibility = View.GONE
            setPadding(dp(12), dp(6), dp(12), dp(8))
        }
        menuKabi = FrameLayout(this)

        val dikey = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(kaydirici, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
            addView(geriAlKabi, kartYerlesim(ustBoslukDp = 0))
            addView(menuKabi, kartYerlesim(ustBoslukDp = 0))
            // Sistem çubuğu boşlukları: üst boşluk içeriğe, alt boşluk menüye verilir; arka plan tüm ekranı doldurur.
            setOnApplyWindowInsetsListener { gorunum, insets ->
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    val cubuk = insets.getInsets(
                        WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout(),
                    )
                    gorunum.setPadding(cubuk.left, cubuk.top, cubuk.right, 0)
                    menuKabi.setPadding(0, 0, 0, cubuk.bottom)
                }
                insets
            }
        }
        kok.addView(
            dikey,
            FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT),
        )
        return kok
    }

    private fun ustSimgeDugmesi(simge: Int, aciklama: String, tiklama: () -> Unit): ImageView =
        ImageView(this).apply {
            setImageResource(simge)
            setColorFilter(Tema.YAZI)
            contentDescription = aciklama
            setPadding(dp(12), dp(12), dp(12), dp(12))
            setOnClickListener { tiklama() }
        }

    private fun menuyuCiz() {
        menuKabi.removeAllViews()
        if (!depo.eslesmisMi()) {
            // Menü yokken de şehir sistem çubuğunun üstünde havada kalmasın.
            menuKabi.background = if (depo.tema == Tema.SEHIR) parcalar.menuZemini() else null
            return
        }
        menuKabi.background = parcalar.menuZemini()
        menuKabi.addView(parcalar.altMenu(sekme) { sekmeAc(it) })
    }

    private fun sekmeAc(yeni: Sekme) {
        if (yeni != sekme) {
            sekme = yeni
            panoyuCiz()
        }
        kaydirici.scrollTo(0, 0)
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
            // Süresi dolmamış tek dokunuş, bu pencerede verilecek kararı sonradan ezmesin.
            bekleyeniGonder()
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
                setTextColor(tema.soluk)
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
        menuyuCiz()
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
        val bugun = SehirHesabi.tarihCoz(ozet.bugun) ?: LocalDate.now()
        when (sekme) {
            Sekme.BUGUN -> bugunuCiz(ozet, bugun)
            Sekme.PLAN -> planiCiz(ozet, bugun)
            Sekme.HEDEFLER -> hedefleriCiz(ozet, simdiMs)
            Sekme.GECMIS -> gecmisiCiz(ozet, bugun)
        }
        icerikKabi.addView(altBilgiSatiri(ozet, simdiMs, bekleyenler.size))
    }

    /** Telefonda iki parça alt alta, tablette yan yana. */
    private fun ikiParca(sol: View, sag: View, ustBoslukDp: Int) {
        val plan = yerlesimPlani()
        if (!plan.ikiSutunluMu) {
            icerikKabi.addView(sol, kartYerlesim(ustBoslukDp = 0))
            icerikKabi.addView(sag, kartYerlesim(ustBoslukDp = ustBoslukDp))
            return
        }
        val satir = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            isBaselineAligned = false
            addView(sol, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, plan.solAgirlik))
            addView(
                sag,
                LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, plan.sagAgirlik).apply {
                    marginStart = dp(plan.sutunArasiBoslukDp)
                },
            )
        }
        icerikKabi.addView(satir, kartYerlesim(ustBoslukDp = 0))
    }

    private fun dikeyKap(): LinearLayout = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }

    private fun bugunuCiz(ozet: WidgetOzeti, bugun: LocalDate) {
        val p = parcalar
        val isler = SehirHesabi.gunIsi(ozet)
        val parlasin = sonBiten in 0 until isler.biten
        sonBiten = isler.biten

        val sol = dikeyKap()
        sol.addView(p.sehirBasligi(ozet, isler, bugun, parlasin))
        for (satir in SehirHesabi.yaklasanlar(ozet.plan, bugun)) {
            sol.addView(p.yaklasanSatiri(satir, bugun), kartYerlesim(ustBoslukDp = 10))
        }

        val sag = dikeyKap()
        val gorevler = ozet.gorevOzeti.aciklar
        if (gorevler.isNotEmpty()) {
            val fazla = gorevler.size - EN_COK_GOREV
            val kart = p.kart()
            kart.addView(
                if (fazla > 0) {
                    p.kartBasligi("Görevler", "+$fazla daha") { sekmeAc(Sekme.PLAN) }
                } else {
                    p.kartBasligi("Görevler")
                },
            )
            for (g in gorevler.take(EN_COK_GOREV)) {
                kart.addView(p.gorevSatiri(g, ozet.gorevOzeti.saatDilimi) { AyarlarActivity.paneliAc(this) })
            }
            sag.addView(kart, kartYerlesim(ustBoslukDp = 0))
        }
        if (ozet.kartlar.isNotEmpty()) {
            val kart = p.kart()
            kart.addView(p.kartBasligi("Hedefler"))
            for (k in ozet.kartlar) kart.addView(p.hedefSatiri(k, hedefDokunusu(ozet, k.hedefId)))
            sag.addView(kart, kartYerlesim(ustBoslukDp = if (sag.childCount > 0) 12 else 0))
        } else if (gorevler.isEmpty()) {
            sag.addView(bosHedefKarti(), kartYerlesim(ustBoslukDp = 0))
        }
        ikiParca(sol, sag, ustBoslukDp = 12)
    }

    /** Elle işaretlenen hedef tek dokunuşla biter; ölçülen hedefte seçenek penceresi açılır. */
    private fun hedefDokunusu(ozet: WidgetOzeti, hedefId: String): (() -> Unit)? {
        val hedef = ozet.isaretHedefleri.firstOrNull { it.hedefId == hedefId } ?: return null
        return {
            if (SehirHesabi.tekDokunuslaBiterMi(hedef)) {
                tekDokunuslaBitir(hedef, ozet.bugun)
            } else {
                bekleyeniGonder()
                IsaretPenceresi.ac(this, hedef, ozet.bugun) { panoyuCiz() }
            }
        }
    }

    private fun planiCiz(ozet: WidgetOzeti, bugun: LocalDate) {
        val p = parcalar
        icerikKabi.addView(p.ekranBasligi(SehirHesabi.planMetni(ozet.plan), null))
        val gruplar = ozet.plan.groupBy { it.yer }
        fun grup(yer: String, ad: String) {
            val satirlar = gruplar[yer].orEmpty()
            if (satirlar.isEmpty()) return
            val kart = p.kart()
            kart.addView(p.kartBasligi(ad))
            satirlar.forEach { kart.addView(p.planSatiri(it)) }
            icerikKabi.addView(kart, kartYerlesim(ustBoslukDp = 10))
        }
        grup("geciken", "Gecikenler")
        for (i in 0 until SehirHesabi.PLAN_GUN) {
            val gun = bugun.plusDays(i.toLong())
            grup(gun.toString(), SehirHesabi.gunBasligi(gun, bugun))
        }
        grup("hafta", "Bu hafta içinde")
        grup("sonra", "Daha sonra")
        icerikKabi.addView(p.baglanti("Planı panelde düzenle") { AyarlarActivity.paneliAc(this) })
    }

    private fun hedefleriCiz(ozet: WidgetOzeti, simdiMs: Long) {
        val gecen = Tempo.gunIlerlemesi(ozet, simdiMs)
        val plan = yerlesimPlani()
        val odak = Tempo.odak(ozet, simdiMs)
        val renkliKartlar = ozet.kartlar.mapIndexed { i, kart -> kart to tema.hedefRengi(i) }
        val aciklar = renkliKartlar.filter { !Tempo.tamamMi(it.first) }
        val bitenler = renkliKartlar.filter { Tempo.tamamMi(it.first) }
        val kartIdleri = ozet.kartlar.map { it.hedefId }.toSet()
        val digerleri = ozet.isaretHedefleri.filter { it.hedefId !in kartIdleri }

        val sol = dikeyKap()
        sol.addView(parcalar.ekranBasligi(SehirHesabi.hedefMetni(ozet), null))
        if (odak != null) sol.addView(odakKarti(odak), kartYerlesim(ustBoslukDp = 8))

        val sag = dikeyKap()
        if (ozet.kartlar.isEmpty()) {
            sag.addView(bosHedefKarti(), kartYerlesim(ustBoslukDp = 0))
        } else {
            hedefKartlariniEkle(sag, aciklar, gecen, plan.hedefKartlariCiftliMi, ilkUstBoslukDp = 0)
        }
        if (bitenler.isNotEmpty()) {
            sag.addView(tamamlananlarKutusu(bitenler), kartYerlesim(ustBoslukDp = if (sag.childCount > 0) 10 else 0))
        }
        if (digerleri.isNotEmpty()) {
            sag.addView(isaretKutusu(digerleri), kartYerlesim(ustBoslukDp = if (sag.childCount > 0) 10 else 0))
        }
        sag.addView(hedefleriYonetKarti(tema), kartYerlesim(ustBoslukDp = 12))
        ikiParca(sol, sag, ustBoslukDp = 10)
    }

    private fun gecmisiCiz(ozet: WidgetOzeti, bugun: LocalDate) {
        ikiParca(zincirKutusu(ozet, tema), parcalar.gecmisKarti(ozet, bugun), ustBoslukDp = 12)
        icerikKabi.addView(parcalar.baglanti("Ayrıntılı geçmiş panelde") { AyarlarActivity.paneliAc(this) })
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
                setTextColor(tema.soluk)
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
                setTextColor(tema.soluk)
            },
        )
        return kart
    }

    /** Büyük rakamların yazısı: şehirde başlıklarla aynı, eski temalarda ince sistem yazısı. */
    private fun rakamYazisi(eski: String): Typeface =
        if (tema == Tema.SEHIR) resources.getFont(R.font.baloo2) else Typeface.create(eski, Typeface.NORMAL)

    /** Sol renkli dikey çizgili "ŞİMDİ / DİKKAT / BUGÜN" kartı. */
    private fun odakKarti(odak: Odak): View {
        val (cizgiUst, cizgiAlt, vurguRenk) = when (odak.ton) {
            "yetismez" -> Triple(Tema.KIRMIZI, 0xFFE11D48.toInt(), 0xFFFCA5A5.toInt())
            "geride" -> Triple(Tema.TURUNCU, 0xFFF43F5E.toInt(), 0xFFFDBA74.toInt())
            else -> if (tema == Tema.SEHIR) {
                Triple(0xFF6CC3B5.toInt(), 0xFF2F7F78.toInt(), 0xFF7FD6C8.toInt())
            } else {
                Triple(Tema.YESIL, 0xFF22D3EE.toInt(), 0xFF6EE7B7.toInt())
            }
        }

        val kart = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            background = kartArkaPlani(tema, resources.displayMetrics.density)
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
                    HalkaVerisi(tema.hedefRengi(i), PanoMetni.halkaOrani(k).toFloat())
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
                typeface = rakamYazisi("sans-serif-thin")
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
                setTextColor(tema.soluk)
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
                typeface = rakamYazisi("sans-serif-light")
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
                    setSpan(ForegroundColorSpan(tema.soluk), degerBit, length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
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
            background = kartArkaPlani(tema, resources.displayMetrics.density)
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
                setTextColor(tema.soluk)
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
                setTextColor(tema.soluk)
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
            background = kartArkaPlani(tema, resources.displayMetrics.density)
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

    private companion object {
        const val SEKME = "sekme"
        const val GERI_AL_MS = 5_000L
        const val EN_COK_GOREV = 5
    }
}
