// Mplay: LibretroDroid 0.13.2 with its Kotlin/Java side in source form, so Mplay can
// control each emulated frame (needed for online play). The native libraries (.so) are
// taken unchanged from the published LibretroDroid 0.13.2 package, so no NDK is needed.
plugins {
    id("com.android.library")
    id("kotlin-android")
}

android {
    namespace = "com.swordfish.libretrodroid"
    kotlinOptions {
        jvmTarget = "17"
    }
    defaultConfig {
        consumerProguardFiles("consumer-rules.pro")
    }
    sourceSets["main"].jniLibs.srcDir(layout.buildDirectory.dir("libretrodroid-jni").get().asFile)
}

val libretroDroidAar: Configuration by configurations.creating {
    isTransitive = false
}

dependencies {
    libretroDroidAar("com.github.Swordfish90:LibretroDroid:0.13.2@aar")
    implementation(deps.libs.androidx.lifecycle.runtime)
    implementation(deps.libs.kotlinxCoroutinesAndroid)
}

val extractLibretroDroidJni by tasks.registering(Copy::class) {
    from({ libretroDroidAar.files.map { zipTree(it) } }) {
        include("jni/**/*.so")
        eachFile {
            relativePath = RelativePath(true, *relativePath.segments.drop(1).toTypedArray())
        }
    }
    includeEmptyDirs = false
    into(layout.buildDirectory.dir("libretrodroid-jni"))
}

tasks.named("preBuild") {
    dependsOn(extractLibretroDroidJni)
}
