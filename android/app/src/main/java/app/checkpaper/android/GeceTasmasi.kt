package app.checkpaper.android

import java.time.LocalDate
import java.time.LocalTime
import kotlin.math.max
import kotlin.math.min

/**
 * Gece taşması: 04:00'ü kesintisiz geçen ders bloğu başladığı mantıksal güne yazılır.
 * `packages/core/src/tasma.ts` ile aynı kural; iki taraf da `tasma_vakalari.json` ile sınanır.
 *
 * `dersler`: ders oturumlarının `[baslangicMs, bitisMs]` aralıkları (sırasız ve örtüşen olabilir).
 */
internal class GeceTasmasi(private val ayar: UyariHesabi.Ayar, dersler: List<LongArray>) {
    private val dersler: List<LongArray> = birlestir(dersler)
    private val sinirlar = HashMap<LocalDate, Long>()

    /** `gun` gününün çalışma başlangıcı = bir önceki günün çalışma bitişi. */
    fun sinirMs(gun: LocalDate): Long = sinirlar.getOrPut(gun) {
        val saatSiniri = UyariHesabi.duvarSaatiMs(gun, ayar.gunBaslangici, ayar.zone)
        val son = if (etkinMi(gun.minusDays(1), ayar)) zincirSonuMs(saatSiniri, Long.MAX_VALUE) else null
        if (son == null || son <= saatSiniri) saatSiniri
        else min(son, UyariHesabi.duvarSaatiMs(gun, TAVAN, ayar.zone))
    }

    /** Gösterilen ve manuel tik yazılan gün: gece bloğu sürüyorsa hâlâ dün. */
    fun aktifGun(simdiMs: Long): LocalDate {
        val saatGunu = UyariHesabi.mantiksalGun(simdiMs, ayar.zone, ayar.gunBaslangici)
        val dun = saatGunu.minusDays(1)
        if (!etkinMi(dun, ayar)) return saatGunu
        if (simdiMs >= UyariHesabi.duvarSaatiMs(saatGunu, TAVAN, ayar.zone)) return saatGunu
        val son = zincirSonuMs(UyariHesabi.duvarSaatiMs(saatGunu, ayar.gunBaslangici, ayar.zone), simdiMs)
        return if (son != null && araKisaMi(son, simdiMs)) dun else saatGunu
    }

    /** `sinirMs`den önce başlamış derse kısa aralarla bağlanan zincirin sonu; `simdiMs` sonrası yok sayılır. */
    private fun zincirSonuMs(sinirMs: Long, simdiMs: Long): Long? {
        val ilk = dersler.indexOfLast { it[0] < sinirMs }
        if (ilk < 0 || dersler[ilk][0] >= simdiMs) return null
        var son = min(dersler[ilk][1], simdiMs)
        for (i in ilk + 1 until dersler.size) {
            val ders = dersler[i]
            if (ders[0] >= simdiMs || !araKisaMi(son, ders[0])) break
            son = min(ders[1], simdiMs)
        }
        return son
    }

    companion object {
        const val EN_COK_ARA_DK = 45
        val TAVAN: LocalTime = LocalTime.of(7, 0)

        /** Çalışma sınırını kullanan kategoriler; diğerleri hep gün başlangıcında bölünür. */
        fun uyanKategori(kategori: String): Boolean = kategori == "ders" || kategori == "satranc"

        fun etkinMi(gun: LocalDate, ayar: UyariHesabi.Ayar): Boolean {
            val baslangic = ayar.tasmaBaslangic ?: return false
            return !gun.isBefore(baslangic) &&
                ayar.gunBaslangici.isAfter(LocalTime.MIDNIGHT) && ayar.gunBaslangici.isBefore(TAVAN)
        }

        /** Cihazlar arası milisaniye farkı sonucu değiştirmesin diye boşluk tam saniyeyle ölçülür. */
        private fun araKisaMi(oncekiBitisMs: Long, sonrakiBaslangicMs: Long): Boolean =
            Math.round(sonrakiBaslangicMs / 1000.0) - Math.round(oncekiBitisMs / 1000.0) <= EN_COK_ARA_DK * 60L

        private fun birlestir(dersler: List<LongArray>): List<LongArray> {
            val birlesik = ArrayList<LongArray>()
            for (d in dersler.filter { it[1] > it[0] }.sortedBy { it[0] }) {
                val son = birlesik.lastOrNull()
                if (son != null && d[0] <= son[1]) son[1] = max(son[1], d[1]) else birlesik.add(d.copyOf())
            }
            return birlesik
        }
    }
}
