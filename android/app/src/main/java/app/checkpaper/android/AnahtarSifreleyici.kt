package app.checkpaper.android

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.GeneralSecurityException
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Cihaz anahtarını SharedPreferences'ta açık metin tutmamak için Android Keystore'daki AES-256-GCM anahtarıyla
 * şifreler. Şifreleme anahtarı cihazdan çıkmaz; yedekten başka cihaza dönülürse çözülemez ve eşleştirme
 * düşer (güvenli taraf). `androidx.security:security-crypto` kullanılmaz: kullanımdan kaldırıldı.
 */
class AnahtarSifreleyici {
    private fun anahtarAl(): SecretKey {
        val depo = KeyStore.getInstance(SAGLAYICI).apply { load(null) }
        (depo.getKey(TAKMA_AD, null) as? SecretKey)?.let { return it }

        val uretici = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, SAGLAYICI)
        uretici.init(
            KeyGenParameterSpec.Builder(
                TAKMA_AD,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return uretici.generateKey()
    }

    /** `base64(iv):base64(şifreli)` döndürür. */
    fun sifrele(duz: String): String {
        val sifre = Cipher.getInstance(DONUSUM)
        sifre.init(Cipher.ENCRYPT_MODE, anahtarAl())
        val sifreli = sifre.doFinal(duz.toByteArray(Charsets.UTF_8))
        return Base64.encodeToString(sifre.iv, Base64.NO_WRAP) + ":" +
            Base64.encodeToString(sifreli, Base64.NO_WRAP)
    }

    /** Çözülemezse (anahtar kaybı, bozuk veri) `null`. */
    fun coz(sifreli: String): String? {
        val parcalar = sifreli.split(":")
        if (parcalar.size != 2) return null
        return try {
            val iv = Base64.decode(parcalar[0], Base64.NO_WRAP)
            val veri = Base64.decode(parcalar[1], Base64.NO_WRAP)
            val sifre = Cipher.getInstance(DONUSUM)
            sifre.init(Cipher.DECRYPT_MODE, anahtarAl(), GCMParameterSpec(128, iv))
            String(sifre.doFinal(veri), Charsets.UTF_8)
        } catch (e: GeneralSecurityException) {
            null
        } catch (e: IllegalArgumentException) {
            null
        }
    }

    private companion object {
        const val SAGLAYICI = "AndroidKeyStore"
        const val TAKMA_AD = "checkpaper_cihaz_anahtari"
        const val DONUSUM = "AES/GCM/NoPadding"
    }
}
