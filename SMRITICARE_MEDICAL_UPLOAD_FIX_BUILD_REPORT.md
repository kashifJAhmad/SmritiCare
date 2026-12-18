# SmritiCare Medical Upload Fix APK Build Report

**Date:** 2026-12-18
**Repository:** `D:\GitHub\SmritiCare`
**Scope:** Local Android release build and automated verification only. No APK was installed and no production service was changed.

## Result

**PASSED — release APK prepared for physical-device verification.**

- APK: `D:\GitHub\SmritiCare\release-artifacts\SmritiCare_MedicalUpload_Fix_20261218.apk`
- File size: 75,709,292 bytes
- APK SHA-256: `BC49014DA4692F55F74334A3AA76794D8D2960537BED11E0E8E482A2754ADD38`
- Package: `com.kashif00.SmritiCare`
- Version: `1.5.1` (`versionCode` 7)
- Signing certificate DN: `CN=SmritiCare, OU=Mobile, O=SmritiCare, L=Unknown, ST=Unknown, C=IN`
- Signing certificate SHA-256: `09161006f60ce63e6d67c56e7d8f778a2d8a54501cf0a08489053e2ed067468c`
- Certificate comparison: **MATCH** with the fingerprint supplied for the installed Vivo app.
- `apksigner verify`: **PASSED**.
- `aapt dump badging`: package and version match expected values.
- Embedded React Native bundle: production API `https://smriticare-api.duckdns.org` present; Android emulator API URL absent.

The release keystore at `D:\.gradle\smriticare-upload.keystore` was inspected without printing credentials. Its certificate fingerprint matches the installed application certificate. The active Gradle user properties contain all four release signing properties and resolve to this same keystore. The existing release signing configuration and package identity were retained.

## APK preservation

Before Gradle ran, all 34 APK files found recursively in the repository were copied to:

`D:\GitHub\SmritiCare\release-artifacts\apk-backups\MedicalUploadFix_20261218_191238`

Each source and backup SHA-256 was compared and matched. The inventory is saved as `APK_BACKUP_SHA256.txt` in that directory. The Gradle release output path and requested dated artifact path did not exist before the build, so no pre-existing APK was overwritten. The new artifact was copied to its unique requested name.

## Checks run

- `npx tsc --noEmit` — **PASSED**.
- `npx jest --runInBand` — **PASSED**, 10 suites / 49 tests.
- `git diff --check` — **PASSED** before building; only Git line-ending conversion notices were printed.
- `:app:assembleRelease` — **PASSED**, `BUILD SUCCESSFUL in 4m 41s` (590 actionable tasks; 44 executed, 546 up-to-date).
- APK signature, package/version, certificate, and embedded production API checks — **PASSED**.

Build emitted an Android SDK tooling warning about SDK XML v4 being read by a tool supporting up to v3, plus Gradle deprecation warnings for future Gradle 10 compatibility. Neither prevented the release build.

## Installation command (not executed)

After reviewing the artifact and confirming the phone is authorized, the exact in-place update command is:

```powershell
adb -s DEDYRKIZOZQWFQJJ install -r "D:\GitHub\SmritiCare\release-artifacts\SmritiCare_MedicalUpload_Fix_20261218.apk"
```

This command was **not run**. The existing app was not uninstalled, app data was not cleared, and no device-side verification is claimed.

## Production and remaining verification

- Backend deployment, production Nginx/PM2, database, AWS/S3, and environment configuration were not changed.
- No production test upload was performed.
- The actual component returning the phone's original 413 remains unverified until a request from this updated build is correlated with response headers and production logs.
- Physical-device upload verification remains pending. Use a non-production test account and an isolated test backend/storage environment if available.
- No files inside `web/` were modified.
- No commit or push was made.
