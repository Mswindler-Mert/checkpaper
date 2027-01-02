package app.checkpaper.android

import android.app.Activity
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.text.SpannableString
import android.text.TextUtils
import android.text.style.ForegroundColorSpan
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import java.time.Instant
import java.time.LocalDate
import java.time.format.DateTimeFormatter

/** Alt menüdeki dört ekran; panelin menüsüyle aynı adlar ve sıra. */
enum class Sekme(val ad: String, val simge: Int) {
    BUGUN("Bugün", R.drawable.simge_bugun),
    PLAN("Plan", R.drawable.simge_plan),
    HEDEFLER("Hedefler", R.drawable.simge_hedefler),
    GECMIS("Geçmiş", R.drawable.simge_gecmis),
}

/** Gece şehri ekranlarının ortak parçaları: başlık, kart, satır, alt menü, "geri al" çubuğu. */
class SehirParcalari(private val etkinlik: Activity, private val tema: Tema) {
    private val yaziTipi: Typeface = etkinlik.resources.getFont(R.font.baloo2)

    fun dp(deger: Int): Int = TypedValue.applyDimension(
        TypedValue.COMPLEX_UNIT_DIP, deger.toFloat(), etkinlik.resources.displayMetrics,
    ).toInt()

    fun metin(yazi: CharSequence, boyut: Float, renk: Int = Tema.YAZI, kalin: Boolean = false): TextView =
        TextView(etkinlik).apply {
            text = yazi
            setTextSize(TypedValue.COMPLEX_UNIT_SP, boyut)
            setTextColor(renk)
            if (kalin) {
                typeface = yaziTipi
                includeFontPadding = false
            }
        }

    fun satirYerlesimi(ustDp: Int = 0): LinearLayout.LayoutParams =
        LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(ustDp) }

    private fun esnek(): LinearLayout.LayoutParams = LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f)

    fun kart(): LinearLayout = LinearLayout(etkinlik).apply {
        orientation = LinearLayout.VERTICAL
        background = kartArkaPlani(tema, etkinlik.resources.displayMetrics.density)
        setPadding(dp(16), dp(14), dp(16), dp(10))
    }

    /** Kart başlığı; sağda isteğe bağlı kısa bilgi ya da dokunulabilir geçiş. */
    fun kartBasligi(ad: String, sag: String? = null, tiklama: (() -> Unit)? = null): View =
        LinearLayout(etkinlik).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, 0, 0, dp(4))
            addView(metin(ad, 17f, kalin = true), esnek())
            if (sag != null) {
                addView(
                    metin(sag, 14f, if (tiklama != null) tema.vurgu else tema.soluk).apply {
                        if (tiklama != null) {
                            setPadding(dp(12), dp(8), 0, dp(8))
                            setOnClickListener { tiklama() }
                        }
                    },
                )
            }
        }

    /** Ekranın tek büyük cevabı ve altındaki kısa satır. */
    fun ekranBasligi(buyuk: String, alt: String?): View = LinearLayout(etkinlik).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(2), dp(6), dp(2), dp(4))
        addView(metin(buyuk, 32f, kalin = true))
        if (!alt.isNullOrEmpty()) addView(metin(alt, 15f, tema.soluk), satirYerlesimi(2))
    }

    fun sehirBasligi(ozet: WidgetOzeti, isler: GunIsi, bugun: LocalDate, parlasin: Boolean): View {
        val kap = FrameLayout(etkinlik)
        val sehir = HaftaSehriGorunumu(etkinlik).apply {
            ayarla(SehirHesabi.haftaSehri(ozet, bugun), isler.oran, parlasin)
            contentDescription = "Son yedi gün. Bugün ${isler.toplam} işten ${isler.biten} tanesi bitti."
        }
        kap.addView(sehir, FrameLayout.LayoutParams(MATCH_PARENT, dp(204)))
        val alt = SehirHesabi.seriMetni(ozet) + if (ozet.kalkanKullanildi) " · kalkan kullanıldı" else ""
        kap.addView(
            ekranBasligi(SehirHesabi.kalanMetni(isler), alt),
            FrameLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { marginEnd = dp(64) },
        )
        return kap
    }

    /** Yaklaşan sınav ya da teslim: tek satır, sağda kaç gün kaldığı. */
    fun yaklasanSatiri(satir: PlanSatiri, bugun: LocalDate): View {
        val tarih = SehirHesabi.tarihCoz(satir.tarih)
        return LinearLayout(etkinlik).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = kartArkaPlani(tema, etkinlik.resources.displayMetrics.density)
            setPadding(dp(16), dp(12), dp(16), dp(12))
            addView(
                metin("${satir.baslik} ${SehirHesabi.turAdi(satir.tur).lowercase()}", 16f).apply { tekSatir() },
                esnek().apply { marginEnd = dp(10) },
            )
            if (tarih != null) addView(metin(SehirHesabi.kacGun(tarih, bugun), 18f, tema.vurgu, kalin = true))
        }
    }

    private fun TextView.tekSatir() {
        maxLines = 1
        ellipsize = TextUtils.TruncateAt.END
    }

    fun gorevSatiri(satir: GorevSatiri, tiklama: () -> Unit): View {
        val saat = satir.sonTarihMs?.let {
            val an = Instant.ofEpochMilli(it).atZone(Gorevler.VARSAYILAN_SAAT_DILIMI)
            if (an.hour == 23 && an.minute == 59) null else SAAT.format(an)
        }
        return satirKur(
            simge = onay(yanik = false),
            baslik = satir.baslik,
            sag = if (satir.geciken) "gecikti" else saat.orEmpty(),
            sagRenk = if (satir.geciken) SehirRenk.MERCAN else tema.soluk,
            soluk = false,
            tiklama = tiklama,
        )
    }

    fun hedefSatiri(kart: WidgetKarti, tiklama: (() -> Unit)?): View {
        val bitti = Tempo.tamamMi(kart)
        val asim = PanoMetni.asimMi(kart)
        val elle = kart.birim == "tik"
        return satirKur(
            simge = onay(yanik = bitti, kenar = if (asim) SehirRenk.MERCAN else null),
            baslik = kart.baslik,
            sag = if (elle) "" else WidgetMetni.satirDegeri(kart),
            sagRenk = if (asim) SehirRenk.MERCAN else tema.soluk,
            soluk = bitti,
            tiklama = tiklama,
        )
    }

    fun planSatiri(satir: PlanSatiri): View {
        val sag = ArrayList<String>()
        if (satir.yer == "sonra") SehirHesabi.tarihCoz(satir.tarih)?.let { sag.add(SehirHesabi.kisaTarih(it)) }
        if (satir.saat.isNotEmpty()) sag.add(satir.saat)
        if (satir.dk > 0) sag.add(Tempo.miktar(satir.dk.toDouble(), "dk"))
        val sinav = satir.tur != "gorev"
        return satirKur(
            simge = onay(yanik = satir.bitti, kenar = if (sinav) tema.vurgu else null),
            baslik = if (sinav) "${satir.baslik} ${SehirHesabi.turAdi(satir.tur).lowercase()}" else satir.baslik,
            sag = sag.joinToString(" · "),
            sagRenk = tema.soluk,
            soluk = satir.bitti,
            tiklama = null,
        )
    }

    private fun satirKur(
        simge: View,
        baslik: String,
        sag: String,
        sagRenk: Int,
        soluk: Boolean,
        tiklama: (() -> Unit)?,
    ): View = LinearLayout(etkinlik).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        minimumHeight = dp(48)
        addView(simge, LinearLayout.LayoutParams(dp(30), dp(30)).apply { marginEnd = dp(12) })
        addView(
            metin(baslik, 16f, if (soluk) tema.soluk else Tema.YAZI).apply {
                tekSatir()
                if (soluk) paintFlags = paintFlags or Paint.STRIKE_THRU_TEXT_FLAG
            },
            esnek().apply { marginEnd = dp(10) },
        )
        if (sag.isNotEmpty()) addView(metin(sag, 14f, sagRenk))
        if (tiklama != null) setOnClickListener { tiklama() }
    }

    /** Yuvarlak onay: boşken karanlık, iş bitince ay gibi yanar (paneldekiyle aynı). */
    private fun onay(yanik: Boolean, kenar: Int? = null): View = TextView(etkinlik).apply {
        text = if (yanik) "✓" else ""
        gravity = Gravity.CENTER
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
        setTypeface(null, Typeface.BOLD)
        setTextColor(SehirRenk.MUREKKEP)
        background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(if (yanik) SehirRenk.ISIK else SehirRenk.SONUK)
            if (kenar != null) setStroke(dp(2), kenar)
        }
    }

    /** Geçmiş ekranındaki 5 haftalık bina ve renklerin anlamı. */
    fun gecmisKarti(ozet: WidgetOzeti, bugun: LocalDate): View {
        val izgara = SehirHesabi.gecmisIzgarasi(ozet.gecmis, bugun)
        return kart().apply {
            addView(kartBasligi("Son 5 hafta"))
            addView(metin(SehirHesabi.gecmisMetni(izgara), 14f, tema.soluk))
            addView(
                GecmisBinasiGorunumu(etkinlik).apply {
                    ayarla(izgara)
                    contentDescription = SehirHesabi.gecmisMetni(izgara)
                },
                satirYerlesimi(12),
            )
            val anlam = AkisYerlesimi(etkinlik).apply {
                yatayBosluk = dp(14)
                dikeyBosluk = dp(4)
            }
            for ((ad, halka) in listOf("Tam" to "tam", "Bronz" to "bronz", "Kalkan" to "kalkan", "Boş" to "yok")) {
                anlam.addView(
                    metin("", 13f, tema.soluk).apply {
                        text = SpannableString("■ $ad").apply {
                            setSpan(ForegroundColorSpan(SehirRenk.halkaRengi(halka)), 0, 1, 0)
                        }
                        contentDescription = ad
                    },
                )
            }
            addView(anlam, satirYerlesimi(8).apply { bottomMargin = dp(4) })
        }
    }

    fun baglanti(yazi: String, tiklama: () -> Unit): View = metin(yazi, 15f, tema.vurgu).apply {
        gravity = Gravity.CENTER
        setPadding(dp(8), dp(14), dp(8), dp(10))
        setOnClickListener { tiklama() }
    }

    fun altMenu(secili: Sekme, secildi: (Sekme) -> Unit): LinearLayout = LinearLayout(etkinlik).apply {
        orientation = LinearLayout.HORIZONTAL
        for (sekme in Sekme.entries) {
            val acik = sekme == secili
            val renk = if (acik) tema.vurgu else tema.soluk
            val dugme = LinearLayout(etkinlik).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
                isSelected = acik
                contentDescription = sekme.ad
                setPadding(0, dp(9), 0, dp(7))
                addView(
                    ImageView(etkinlik).apply {
                        setImageResource(sekme.simge)
                        setColorFilter(renk)
                    },
                    LinearLayout.LayoutParams(dp(24), dp(24)),
                )
                addView(metin(sekme.ad, 13f, renk, kalin = true), LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { topMargin = dp(4) })
                setOnClickListener { secildi(sekme) }
            }
            addView(dugme, esnek())
        }
    }

    fun menuZemini(): Drawable = GradientDrawable().apply {
        setColor(if (tema.kart != 0) 0xFF0B2445.toInt() else renkteAlfa(koyulastir(tema.zemin3, 0.7f), 0xF2))
    }

    /** Ekranın altında 5 saniye duran "bitti, geri al" çubuğu. */
    fun geriAlCubugu(yazi: String, geriAl: () -> Unit): View = LinearLayout(etkinlik).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        setPadding(dp(16), dp(8), dp(8), dp(8))
        background = GradientDrawable().apply {
            cornerRadius = dp(16).toFloat()
            setColor(0xFF0E2A50.toInt())
            setStroke(dp(1), 0xFF2B5C9B.toInt())
        }
        addView(metin(yazi, 15f).apply { tekSatir() }, esnek().apply { marginEnd = dp(10) })
        addView(
            metin("Geri al", 16f, SehirRenk.MUREKKEP, kalin = true).apply {
                gravity = Gravity.CENTER
                setPadding(dp(18), dp(12), dp(18), dp(12))
                background = GradientDrawable().apply {
                    cornerRadius = dp(12).toFloat()
                    setColor(SehirRenk.ISIK)
                }
                setOnClickListener { geriAl() }
            },
        )
    }

    private companion object {
        val SAAT: DateTimeFormatter = DateTimeFormatter.ofPattern("HH:mm")
    }
}

/** Temanın kart zemini: Gece Şehri'nde düz lacivert, eski temalarda yarı saydam cam. */
internal fun kartArkaPlani(tema: Tema, density: Float): Drawable =
    if (tema.kart == 0) {
        camArkaPlan(density)
    } else {
        GradientDrawable().apply {
            cornerRadius = 18f * density
            setColor(tema.kart)
        }
    }
