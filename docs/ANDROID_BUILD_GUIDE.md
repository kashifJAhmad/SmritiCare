# SmritiCare Android Build Guide

## Prerequisites
- **Node.js:** `>= 22.11.0`
- **Java:** JDK 17+
- **Android SDK:** Compile SDK 36, Target SDK 36, Min SDK 24, Build Tools `36.0.0`, NDK `27.1.12297006`
- **Gradle:** Wrapper `9.3.1` (`android/gradlew.bat`)

## Application Identity
- **App Name:** `SmritiCare` (`android/app/src/main/res/values/strings.xml`)
- **Package ID / Namespace:** `com.kashif00.SmritiCare` (`android/app/build.gradle`)

## Build Commands

### Debug APK
```powershell
cd android
.\gradlew.bat assembleDebug --no-daemon
```
Output: `android/app/build/outputs/apk/debug/app-debug.apk`

### Release AAB (Signed)
Configure signing credentials in `~/.gradle/gradle.properties` (never commit to git):
```properties
MYAPP_UPLOAD_STORE_FILE=smriticare-upload.keystore
MYAPP_UPLOAD_STORE_PASSWORD=***
MYAPP_UPLOAD_KEY_ALIAS=***
MYAPP_UPLOAD_KEY_PASSWORD=***
```
Then run:
```powershell
cd android
.\gradlew.bat bundleRelease --no-daemon
```
Output: `android/app/build/outputs/bundle/release/app-release.aab`
