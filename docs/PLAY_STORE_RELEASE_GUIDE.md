# SmritiCare Google Play Release Guide

## 1. Application Identity
- **App Name:** `SmritiCare`
- **Package ID:** `com.kashif00.SmritiCare`
- **Version Code / Name:** Set in `android/app/build.gradle`. The verified existing release baseline is version `1.5.1` / code `7`; increment the code for an in-place app update.

## 2. Release Signing
`android/app/build.gradle` is configured to read signing credentials from Gradle properties (`MYAPP_UPLOAD_STORE_FILE`, `MYAPP_UPLOAD_STORE_PASSWORD`, `MYAPP_UPLOAD_KEY_ALIAS`, `MYAPP_UPLOAD_KEY_PASSWORD`) without committing secrets to git.

To generate the signed AAB:
```powershell
cd android
.\gradlew.bat bundleRelease --no-daemon
```
Output: `android/app/build/outputs/bundle/release/app-release.aab`

## 3. Play Store Metadata Checklist
- **Short Description:** Cognitive-care, memory support, medication reminders, and caregiver safety for individuals with memory difficulties.
- **Permissions Justifications:**
  - `RECORD_AUDIO`: Voice assistant and audio memory recording.
  - `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION`: Patient safety location sharing (consent-gated).
  - `POST_NOTIFICATIONS`: Medication, task, and emergency alerts.
  - `CAMERA`: Capturing memory photos and profile images.
- **Medical Disclaimer:** SmritiCare is a cognitive-care support tool and is not a replacement for professional medical or emergency services.
