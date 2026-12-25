import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Kendi keystore'umuzla imzalama: CI, GitHub Secret'tan çözdüğü dosyanın yolunu ve parolaları ortam
// değişkenleriyle verir. Tanımlı değilse (yerel derleme, fork PR'ları, Secret henüz yok) standart debug
// imzasına düşer; derleme kırılmaz.
val keystoreYolu: String? = System.getenv("CHECKPAPER_KEYSTORE_PATH")
val ozelImzaVar = !keystoreYolu.isNullOrBlank() && file(keystoreYolu).isFile

android {
    namespace = "app.checkpaper.android"
    compileSdk = 36

    defaultConfig {
        applicationId = "app.checkpaper.android"
        minSdk = 28
        targetSdk = 35
        versionCode = 6
        versionName = "0.5.0"
    }

    signingConfigs {
        if (ozelImzaVar) {
            create("checkpaper") {
                storeFile = file(keystoreYolu!!)
                storePassword = System.getenv("CHECKPAPER_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("CHECKPAPER_KEY_ALIAS")
                keyPassword = System.getenv("CHECKPAPER_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        debug {
            if (ozelImzaVar) {
                signingConfig = signingConfigs.getByName("checkpaper")
            }
        }
        // Yayın (android-release.yml): debug imzasına düşmez, keystore yoksa APK imzasız kalır.
        release {
            if (ozelImzaVar) {
                signingConfig = signingConfigs.getByName("checkpaper")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        abortOnError = true
        warningsAsErrors = false
        checkReleaseBuilds = false
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}

dependencies {
    implementation("androidx.work:work-runtime:2.9.1")
    // Health Connect (adım + uyku aggregate). Okuma izni sözleşmesi androidx.activity türlerini kullanır;
    // düz Activity ile çalıştığımız için açıkça eklenir. runBlocking için coroutines.
    implementation("androidx.health.connect:connect-client:1.1.0")
    implementation("androidx.activity:activity:1.9.3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")

    testImplementation("junit:junit:4.13.2")
    // Birim testleri düz JVM'de koşar; android.jar içindeki org.json iskeletleri çalışmaz.
    testImplementation("org.json:json:20240303")
}
