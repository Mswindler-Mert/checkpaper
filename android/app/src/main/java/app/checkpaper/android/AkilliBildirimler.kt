package app.checkpaper.android

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import java.time.Instant
import java.time.LocalTime
import java.time.ZoneId
import kotlin.math.max

/** Gösterilecek tek bir akıllı bildirim (saf veri; Android bağımlılığı yok). */
data class AkilliBildirim(
    val tur: String,
    val baslik: String,
    val metin: String,
)

/**
 * Akşam "geridesin" hatırlatması ve gün sonu özeti için Android'den bağımsız saf karar mantığı.
 *
 * Kurallar:
 * - Akşam hatırlatması (`hatirlatma`): yerel saat 19:30–22:30 arasında, geride/yetişmez bir `en_az`
 *   hedef varsa günde en çok bir kez (`en_cok` limit uyarıları ayrı `LimitUyarilari` ile gider).
 * - Gün sonu özeti (`ozet`): yerel saat 22:30–23:59 arasında günde en çok bir kez.
 * - Özet 3 saatten eskiyse ya da günlük kart yoksa bildirim üretilmez.
 */
object AkilliKarar {
    const val TUR_HATIRLATMA = "hatirlatma"
    const val TUR_OZET = "ozet"
    const val BASLIK = "Checkpaper"
    const val OZET_EN_FAZLA_YAS_MS = 3L * 60 * 60 * 1000

    val VARSAYILAN_SAAT_DILIMI: ZoneId = ZoneId.of("Europe/Istanbul")

    private val HATIRLATMA_BAS: LocalTime = LocalTime.of(19, 30)
    private val HATIRLATMA_BIT: LocalTime = LocalTime.of(22, 30)
    private val OZET_BAS: LocalTime = LocalTime.of(22, 30)
    private const val KILOMETRE_YAKIN_GUN = 3

    /**
     * Depodaki özetten karar: bekleyen (gönderilmemiş) işaretler uygulanır ve saatler
     * kullanıcının ayarındaki saat dilimine göre okunur.
     */
    fun depodan(
        ozetJson: String?,
        kuyrukJson: String?,
        simdiMs: Long,
        sonGun: (String) -> String?,
    ): Pair<WidgetOzeti, List<AkilliBildirim>>? {
        val ozet = IsaretKuyrugu.optimistikOzet(ozetJson, kuyrukJson) ?: return null
        return ozet to karar(ozet, simdiMs, Gorevler.saatDilimiCoz(ozet.gorevOzeti.saatDilimi), sonGun)
    }

    fun karar(
        ozet: WidgetOzeti,
        simdiMs: Long,
        zone: ZoneId = VARSAYILAN_SAAT_DILIMI,
        sonGun: (String) -> String?,
    ): List<AkilliBildirim> {
        if (ozet.kartlar.isEmpty()) return emptyList()
        if (ozet.hesapMs <= 0L || simdiMs - ozet.hesapMs > OZET_EN_FAZLA_YAS_MS) return emptyList()

        val yerelSaat = Instant.ofEpochMilli(simdiMs).atZone(zone).toLocalTime()
        val liste = ArrayList<AkilliBildirim>()

        if (!yerelSaat.isBefore(HATIRLATMA_BAS) && yerelSaat.isBefore(HATIRLATMA_BIT)) {
            if (sonGun(TUR_HATIRLATMA) != ozet.bugun) {
                aksamHatirlatmasi(ozet, simdiMs)?.let { liste.add(it) }
            }
        }

        if (!yerelSaat.isBefore(OZET_BAS)) {
            if (sonGun(TUR_OZET) != ozet.bugun) {
                gunSonuOzeti(ozet)?.let { liste.add(it) }
            }
        }

        return liste
    }

    /** En acil `en_az` kartı (`yetismez` > `geride`, sonra kart sırası) `Tempo.odak` biçiminde kurar. */
    internal fun aksamHatirlatmasi(ozet: WidgetOzeti, simdiMs: Long): AkilliBildirim? {
        val gecen = Tempo.gunIlerlemesi(ozet, simdiMs)
        var enAcilKart: WidgetKarti? = null
        var enAcilTempo: TempoSonucu? = null
        var enAcilOncelik = Int.MAX_VALUE

        for (kart in ozet.kartlar) {
            if (kart.yon != "en_az" || Tempo.tamamMi(kart)) continue
            val tempo = Tempo.hesapla(kart, gecen)
            val oncelik = when (tempo.durum) {
                TempoDurumu.YETISMEZ -> 0
                TempoDurumu.GERIDE -> 1
                TempoDurumu.YOLUNDA -> continue
            }
            if (oncelik < enAcilOncelik) {
                enAcilOncelik = oncelik
                enAcilKart = kart
                enAcilTempo = tempo
            }
        }

        val kart = enAcilKart ?: return null
        val tempo = enAcilTempo ?: return null
        val beklenenOran = tempo.beklenenOran ?: return null
        val deger = kart.deger ?: 0.0
        val fark = beklenenOran * kart.tamEsik - deger
        if (fark <= 0.0) return null

        val kalan = kart.tamEsik - deger
        val metin = "${kart.baslik}: ${Tempo.miktar(fark, kart.birim)} geridesin. " +
            "Tam halka için ${Tempo.miktar(kalan, kart.birim)} kaldı."
        return AkilliBildirim(TUR_HATIRLATMA, BASLIK, metin)
    }

    /** Gün sonu özeti: tüm hedefler tamamsa kutlama + kilometre taşı; değilse kalan hedef + kalkan notu. */
    internal fun gunSonuOzeti(ozet: WidgetOzeti): AkilliBildirim? {
        if (ozet.kartlar.isEmpty()) return null

        val toplam = ozet.kartlar.size
        val tamam = ozet.kartlar.count { kartTamamMi(it) }

        if (tamam == toplam) {
            val temel = "Gün tamam! Zincir ${ozet.zincir} gün 🔥"
            val ek = kilometreNotu(ozet.zincir)
            val metin = if (ek != null) "$temel $ek" else temel
            return AkilliBildirim(TUR_OZET, BASLIK, metin)
        }

        val eksikEnAz = ozet.kartlar
            .filter { it.yon == "en_az" && !Tempo.tamamMi(it) }
            .minByOrNull { if (it.tamEsik > 0.0) (it.deger ?: 0.0) / it.tamEsik else 0.0 }

        val sb = StringBuilder()
        sb.append("Bugün $tamam/$toplam hedef.")
        if (eksikEnAz != null) {
            val kalan = max(0.0, eksikEnAz.tamEsik - (eksikEnAz.deger ?: 0.0))
            sb.append(" Zinciri korumak için: ${eksikEnAz.baslik} (${Tempo.miktar(kalan, eksikEnAz.birim)} kaldı).")
        } else {
            val asilan = ozet.kartlar.firstOrNull { it.yon == "en_cok" && !kartTamamMi(it) }
            if (asilan != null) {
                val asim = max(0.0, (asilan.deger ?: 0.0) - asilan.tamEsik)
                sb.append(" ${asilan.baslik} limiti ${Tempo.miktar(asim, asilan.birim)} aşıldı.")
            }
        }
        if (ozet.hak > 0) {
            sb.append(" 🛡 Kalkan hakkın var (${ozet.hak}/2), zincir kırılmaz.")
        }
        return AkilliBildirim(TUR_OZET, BASLIK, sb.toString())
    }

    /** Gün sonunda kart tamam mı: `en_az` için `Tempo.tamamMi`, `en_cok` için limit içinde kalmak. */
    internal fun kartTamamMi(kart: WidgetKarti): Boolean =
        if (kart.yon == "en_cok") (kart.deger ?: 0.0) <= kart.tamEsik
        else Tempo.tamamMi(kart)

    /** `core/kilometre.ts` ile aynı kilometre taşı basamakları: 7, 14, 30, 60, 100, 365, sonra 365'in katları. */
    internal fun sonrakiKilometreTasi(zincir: Int): Int {
        val g = max(0, zincir)
        return when {
            g < 7 -> 7
            g < 14 -> 14
            g < 30 -> 30
            g < 60 -> 60
            g < 100 -> 100
            g < 365 -> 365
            else -> (g / 365 + 1) * 365
        }
    }

    /** Unvan yeni değiştiyse, kilometre taşı günüyse ya da sıradaki kilometre taşına 1-3 gün kaldıysa ek not. */
    internal fun kilometreNotu(zincir: Int): String? {
        if (zincir <= 0) return null
        val simdikiUnvan = OzetHesabi.unvan(zincir)
        val oncekiUnvan = OzetHesabi.unvan(zincir - 1)
        if (simdikiUnvan != oncekiUnvan) {
            return "Yeni unvan: $simdikiUnvan!"
        }
        if (zincir == 100 || (zincir >= 365 && zincir % 365 == 0)) {
            return "$zincir. gün kilometre taşı!"
        }
        val sonraki = sonrakiKilometreTasi(zincir)
        val kalan = sonraki - zincir
        if (kalan in 1..KILOMETRE_YAKIN_GUN) {
            val hedefUnvan = OzetHesabi.unvan(sonraki)
            val hedefEtiket = if (hedefUnvan != simdikiUnvan) {
                "$hedefUnvan'e"
            } else {
                "$sonraki. güne"
            }
            return "$hedefEtiket $kalan gün."
        }
        return null
    }
}

/**
 * Akşam "geridesin" hatırlatması ve gün sonu özeti. Önbellekteki özeti (`Depo.widgetOzeti`) okur,
 * ağa çıkmaz. Dönüş: ana ekrandaki kısa durum notu (yoksa `null`).
 */
object AkilliBildirimler {
    const val KANAL = "akilli_bildirimler"

    fun calistir(context: Context, simdiMs: Long): String? {
        val depo = Depo(context)
        if (!depo.akilliBildirim) return "Akıllı bildirim: kapalı"
        if (!depo.eslesmisMi()) return null
        if (!Bildirimci.izinVarMi(context)) return "Akıllı bildirim: izin kapalı"

        val (ozet, bildirimler) = AkilliKarar.depodan(depo.widgetOzeti, depo.bekleyenIsaretlerJson, simdiMs) { tur ->
            depo.akilliSonGun(tur)
        } ?: return null
        if (bildirimler.isEmpty()) return null

        var gosterilen = 0
        var basarisiz = false
        for (bildirim in bildirimler) {
            if (goster(context, bildirim)) {
                depo.akilliSonGunYaz(bildirim.tur, ozet.bugun)
                gosterilen += 1
            } else {
                basarisiz = true
            }
        }
        return when {
            basarisiz && gosterilen == 0 -> "Akıllı bildirim: gösterilemedi"
            gosterilen > 0 -> "Akıllı bildirim: $gosterilen gönderildi"
            else -> null
        }
    }

    internal fun kanalOlustur(yonetici: NotificationManager) {
        if (yonetici.getNotificationChannel(KANAL) != null) return
        yonetici.createNotificationChannel(
            NotificationChannel(KANAL, "Hatırlatma ve günlük özet", NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "Akşam geride kalan hedef hatırlatması ve gün sonu özeti"
            },
        )
    }

    private fun goster(context: Context, bildirim: AkilliBildirim): Boolean {
        if (!Bildirimci.izinVarMi(context)) return false
        val yonetici = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        kanalOlustur(yonetici)

        val ac = PendingIntent.getActivity(
            context,
            bildirim.tur.hashCode(),
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val n = Notification.Builder(context, KANAL)
            .setSmallIcon(R.drawable.ic_bildirim)
            .setContentTitle(bildirim.baslik)
            .setContentText(bildirim.metin)
            .setStyle(Notification.BigTextStyle().bigText(bildirim.metin))
            .setContentIntent(ac)
            .setAutoCancel(true)
            .build()
        return try {
            yonetici.notify("akilli|${bildirim.tur}".hashCode(), n)
            true
        } catch (e: SecurityException) {
            false
        }
    }
}
