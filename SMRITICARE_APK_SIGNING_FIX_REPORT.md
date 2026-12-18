# SmritiCare APK Signing Fix Report

Updated: 2026-12-18

## Result

**PASSED — signing mismatch resolved in a new release APK.** The previous Medical Help artifact was built as a debug APK and therefore used the Android Debug certificate. The existing release keystore was verified and used for a new, uniquely named release APK. No installation was performed; device update remains pending the user's explicit approval.

## Signing configuration

- Android application ID and namespace remain `com.kashif00.SmritiCare`.
- `android/app/build.gradle` already defines separate debug and release signing configurations. Release signing reads `MYAPP_UPLOAD_STORE_FILE`, `MYAPP_UPLOAD_STORE_PASSWORD`, `MYAPP_UPLOAD_KEY_ALIAS`, and `MYAPP_UPLOAD_KEY_PASSWORD` from Gradle project properties.
- The properties are configured in the external Gradle user properties file at `D:\.gradle\gradle.properties`; values were not printed or copied into the repository.
- The configured keystore path resolves to `D:\.gradle\smriticare-upload.keystore`.
- The keystore was read with the configured credentials. Its certificate DN is `CN=SmritiCare, OU=Mobile, O=SmritiCare, L=Unknown, ST=Unknown, C=IN`; its SHA-256 fingerprint matches the installed-app fingerprint exactly: `09161006f60ce63e6d67c56e7d8f778a2d8a54501cf0a08489053e2ed067468c`.
- Existing release APKs inspected with `apksigner` also carry the expected certificate. The prior Medical Help debug APK carries `CN=Android Debug` and fingerprint `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`.
- No signing key, password, alias, application ID, or source signing configuration was changed.

## Build and artifact verification

- Gradle task: `:app:assembleRelease` with a temporary init script that set a unique output filename. The temporary script was removed after the build.
- Result: **BUILD SUCCESSFUL**.
- APK: `release-archive/v1.5.1/SmritiCare_MedicalHelp_Signed_20261218.apk`
- Size: 75,705,664 bytes.
- SHA-256: `55C6F3744B5A406B93B0B4000773D6B4BAC4FBF3D3660A862A4E233C9EA14433`
- `apksigner verify --verbose --print-certs`: passed; one signer; certificate DN and SHA-256 match the installed app.
- APK Analyzer: package `com.kashif00.SmritiCare`, version name `1.5.1`, version code `7`.
- APK Analyzer confirmed the embedded JavaScript bundle at `assets/index.android.bundle`.
- Version code remains 7. Android's update guidance allows the update version code to be equal to or higher than the installed version when package ID and signing certificate match ([Android app updates](https://developer.android.com/google/play/app-updates)).

## APK preservation

Before the release build, 16 APK file entries were copied to `release-artifacts/apk-backups/SigningFix_20261218_152954`; every backup was SHA-256 verified. After Gradle, all 16 entries matched the original hashes. One pre-existing APK under the release build output directory had been removed by Gradle and was restored from its hash-verified backup. No existing APK was overwritten. The new output name did not exist before the build.

## Changes made

- Created this report.
- Created the new uniquely named signed APK.
- No app source, package identity, version, release signing configuration, database, AWS, backend, or web configuration was changed for this signing fix.

## Update status and next step

The new APK is suitable for an in-place update based on package ID, version code, and signing certificate metadata. It has **not** been installed on a device. No app was uninstalled and no application data was cleared.

After reviewing and approving installation, run this from PowerShell with the device connected and authorized:

```powershell
adb install -r "D:\GitHub\SmritiCare\release-artifacts\SmritiCare_MedicalHelp_Signed_20261218.apk"
```

The `-r` option requests replacement/update of the existing package and preserves its app data. Do not use uninstall or data-clear commands. Installation is intentionally awaiting approval.

## Remaining limitations

- Physical-device installation and post-update behavior have not been verified.
- Staging and production were not accessed.
- The release build emitted SDK XML compatibility and Kotlin deprecation/parameter-name warnings; the build completed successfully.
- No APK was uploaded or committed as part of this report.

## Full-app validation note

The web TypeScript check and production build were also run to satisfy the earlier full-app test request. They produced or refreshed ignored generated files under `web/dist`; these build outputs are not included in the commit. No web source, API, route, style, or package configuration was edited for the signing fix. Existing web source changes already present in the working tree were included in the requested local commit.


## Repository archive update

The APK was moved without modification during the repository cleanup to `release-archive/v1.5.1/SmritiCare_MedicalHelp_Signed_20261218.apk`. Its SHA-256 remains `55C6F3744B5A406B93B0B4000773D6B4BAC4FBF3D3660A862A4E233C9EA14433`. The user-reported installed artifact remains at `release-artifacts/SmritiCare_MedicalUpload_Fix_20261218.apk`.
