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
    compileSdk = 35

    defaultConfig {
        applicationId = "app.checkpaper.android"
        minSdk = 28
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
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

    testImplementation("junit:junit:4.13.2")
    // Birim testleri düz JVM'de koşar; android.jar içindeki org.json iskeletleri çalışmaz.
    testImplementation("org.json:json:20240303")
}
