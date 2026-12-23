package app.checkpaper.android

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EslestirmeTest {
    private val anahtar = "ck_0123abcd_" + "a".repeat(64)

    @Test
    fun anahtarBicimi() {
        assertTrue(Eslestirme.anahtarGecerliMi(anahtar))
        assertFalse(Eslestirme.anahtarGecerliMi(anahtar + "x"))
        assertFalse(Eslestirme.anahtarGecerliMi(anahtar.uppercase()))
        assertFalse(Eslestirme.anahtarGecerliMi("ck_kisa"))
        assertFalse(Eslestirme.anahtarGecerliMi(""))
        assertFalse(Eslestirme.anahtarGecerliMi(" $anahtar"))
    }

    @Test
    fun arkaplanAdresiCihazAdresindenTuretilir() {
        assertEquals(
            "https://abc.supabase.co/functions/v1/arkaplan",
            Eslestirme.arkaplanAdresi("https://abc.supabase.co/functions/v1/cihaz"),
        )
        assertEquals(
            "https://db.ornek.com:8443/functions/v1/arkaplan",
            Eslestirme.arkaplanAdresi("https://db.ornek.com:8443/functions/v1/cihaz"),
        )
    }

    @Test
    fun anahtarOnegiYalnizcaOnEkiGosterir() {
        assertEquals("ck_0123abcd", Eslestirme.anahtarOnegi(anahtar))
    }

    @Test
    fun projeAdresiFonksiyonAdresineDonusur() {
        val beklenen = "https://abc.supabase.co/functions/v1/cihaz"
        assertEquals(beklenen, Eslestirme.sunucuAdresiniNormallestir("https://abc.supabase.co"))
        assertEquals(beklenen, Eslestirme.sunucuAdresiniNormallestir("  https://abc.supabase.co/  "))
        assertEquals(beklenen, Eslestirme.sunucuAdresiniNormallestir(beklenen))
        assertEquals(
            "https://db.ornek.com:8443/functions/v1/cihaz",
            Eslestirme.sunucuAdresiniNormallestir("https://db.ornek.com:8443"),
        )
    }

    @Test
    fun guvensizVeyaBozukAdreslerReddedilir() {
        assertNull(Eslestirme.sunucuAdresiniNormallestir(""))
        assertNull(Eslestirme.sunucuAdresiniNormallestir("abc.supabase.co"))
        assertNull(Eslestirme.sunucuAdresiniNormallestir("http://abc.supabase.co"))
        assertNull(Eslestirme.sunucuAdresiniNormallestir("https://kullanici:parola@abc.supabase.co"))
        assertNull(Eslestirme.sunucuAdresiniNormallestir("https://abc.supabase.co?x=1"))
        assertNull(Eslestirme.sunucuAdresiniNormallestir("https://abc.supabase.co/functions/v1/arkaplan"))
        assertNull(Eslestirme.sunucuAdresiniNormallestir("https://abc.supabase.co/baska"))
        assertNull(Eslestirme.sunucuAdresiniNormallestir("https://"))
    }

    @Test
    fun panelAdresiNormallestirilir() {
        assertEquals(
            "https://ornek.pages.dev",
            Eslestirme.panelAdresiniNormallestir("https://ornek.pages.dev"),
        )
        assertEquals(
            "https://ornek.pages.dev",
            Eslestirme.panelAdresiniNormallestir("  https://ornek.pages.dev///  "),
        )
        assertEquals(
            "https://ornek.pages.dev",
            Eslestirme.panelAdresiniNormallestir("ornek.pages.dev"),
        )
        assertEquals(
            "https://x.pages.dev/panel",
            Eslestirme.panelAdresiniNormallestir("https://x.pages.dev/panel/"),
        )
        assertEquals(
            "https://x.pages.dev/panel",
            Eslestirme.panelAdresiniNormallestir("x.pages.dev/panel"),
        )
    }

    @Test
    fun gecersizPanelAdresleriReddedilir() {
        assertNull(Eslestirme.panelAdresiniNormallestir(""))
        assertNull(Eslestirme.panelAdresiniNormallestir("   "))
        assertNull(Eslestirme.panelAdresiniNormallestir("http://ornek.pages.dev"))
        assertNull(Eslestirme.panelAdresiniNormallestir("https://ornek.pages.dev?a=1"))
        assertNull(Eslestirme.panelAdresiniNormallestir("ornek.pages.dev?a=1"))
        assertNull(Eslestirme.panelAdresiniNormallestir("https://ornek.pages.dev#bolum"))
        assertNull(Eslestirme.panelAdresiniNormallestir("https://kullanici:sifre@ornek.pages.dev"))
        assertNull(Eslestirme.panelAdresiniNormallestir("https://"))
        assertNull(Eslestirme.panelAdresiniNormallestir("http://"))
    }

    /** Android'in izlediği her paket adı, core'daki izin listesinde (ve dolayısıyla veritabanında) bulunmalı. */
    @Test
    fun izlenenPaketlerCoreIzinListesindedir() {
        val kaynak = listOf(
            File("../../packages/core/src/uygulamalar.ts"),
            File("../packages/core/src/uygulamalar.ts"),
            File("packages/core/src/uygulamalar.ts"),
        ).firstOrNull { it.isFile }
        assertTrue("packages/core/src/uygulamalar.ts bulunamadı (çalışma dizini: ${File(".").absolutePath})", kaynak != null)

        val metin = kaynak!!.readText()
        for (paket in Uygulamalar.izlenen.keys) {
            assertTrue("$paket core IZINLI_UYGULAMALAR içinde yok", metin.contains("'$paket'"))
        }
    }
}
