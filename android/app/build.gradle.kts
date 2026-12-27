import java.util.Properties

plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.compose.compiler)
  alias(libs.plugins.kotlin.serialization)
}

// Auto-enable Google Services / FCM once android/app/google-services.json is added
if (file("google-services.json").exists()) {
  apply(plugin = "com.google.gms.google-services")
}

val localProps = Properties().apply {
  val f = rootProject.file("local.properties")
  if (f.exists()) f.inputStream().use { load(it) }
}

val keystoreProps = Properties().apply {
  val f = rootProject.file("keystore.properties")
  if (f.exists()) f.inputStream().use { load(it) }
}

val apiBaseUrl = (localProps.getProperty("spark.apiBaseUrl") ?: "https://sparklovo.com").trimEnd('/')
val socketUrl = (localProps.getProperty("spark.socketUrl") ?: "https://ws.sparklovo.com").trimEnd('/')

android {
  namespace = "com.spark.dating"
  compileSdk = 36

  defaultConfig {
    applicationId = "com.sparklovo.app"
    minSdk = 26
    targetSdk = 36
    versionCode = 4
    versionName = "1.0.1"

    buildConfigField("String", "API_BASE_URL", "\"$apiBaseUrl\"")
    buildConfigField("String", "SOCKET_URL", "\"$socketUrl\"")
  }

  flavorDimensions += "distribution"
  productFlavors {
    create("playStore") {
      dimension = "distribution"
      // Strictly Google Play Billing only (100% Google Play Payments Policy compliant)
      buildConfigField("Boolean", "ENABLE_MPESA_IN_APP", "false")
    }
    create("direct") {
      dimension = "distribution"
      // Direct APK distribution: includes Hashback M-Pesa alongside Google Play for Kenya users
      buildConfigField("Boolean", "ENABLE_MPESA_IN_APP", "true")
    }
  }

  signingConfigs {
    if (keystoreProps.getProperty("storeFile") != null) {
      create("release") {
        storeFile = rootProject.file(keystoreProps.getProperty("storeFile"))
        storePassword = keystoreProps.getProperty("storePassword")
        keyAlias = keystoreProps.getProperty("keyAlias")
        keyPassword = keystoreProps.getProperty("keyPassword")
      }
    }
  }

  buildTypes {
    release {
      isMinifyEnabled = false
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
      signingConfigs.findByName("release")?.let { signingConfig = it }
    }
  }

  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_21
    targetCompatibility = JavaVersion.VERSION_21
  }

  buildFeatures {
    compose = true
    aidl = false
    buildConfig = true
    shaders = false
  }

  packaging {
    resources {
      excludes += "/META-INF/{AL2.0,LGPL2.1}"
    }
  }
}

kotlin {
  jvmToolchain(21)
}

dependencies {
  val composeBom = platform(libs.androidx.compose.bom)
  implementation(composeBom)
  androidTestImplementation(composeBom)

  // Core Android & Lifecycle
  implementation(libs.androidx.core.ktx)
  implementation(libs.androidx.lifecycle.runtime.ktx)
  implementation(libs.androidx.lifecycle.runtime.compose)
  implementation(libs.androidx.lifecycle.viewmodel.compose)
  implementation(libs.androidx.activity.compose)
  implementation(libs.androidx.fragment)
  implementation(libs.androidx.datastore.preferences)

  // Compose Material 3 & Icons
  implementation(libs.androidx.compose.ui)
  implementation(libs.androidx.compose.ui.tooling.preview)
  implementation(libs.androidx.compose.material3)
  implementation(libs.androidx.compose.material.icons.extended)
  debugImplementation(libs.androidx.compose.ui.tooling)
  debugImplementation(libs.androidx.compose.ui.test.manifest)

  // Networking, Serialization & Images
  implementation(libs.okhttp)
  implementation(libs.okhttp.logging)
  implementation(libs.retrofit)
  implementation(libs.retrofit.kotlinx.serialization)
  implementation(libs.kotlinx.serialization.json)
  implementation(libs.kotlinx.coroutines.android)
  implementation(libs.kotlinx.coroutines.play.services)
  implementation(libs.coil.compose)
  implementation(libs.coil.network.okhttp)

  // Real-time Socket.io
  implementation(libs.socket.io.client) {
    exclude(group = "org.json", module = "json")
  }

  // Google Play Billing, Location, Firebase Cloud Messaging & LiveKit Calls
  implementation(libs.billing.ktx)
  implementation(libs.play.services.location)
  implementation(libs.firebase.messaging)
  implementation(libs.livekit.android)

  // Tests
  testImplementation(libs.junit)
  testImplementation(libs.kotlinx.coroutines.test)
  androidTestImplementation(libs.androidx.compose.ui.test.junit4)
  androidTestImplementation(libs.androidx.test.core)
  androidTestImplementation(libs.androidx.test.ext.junit)
  androidTestImplementation(libs.androidx.test.runner)
  androidTestImplementation(libs.androidx.test.espresso.core)
}
