# Internal Android APK build report

**Inspection time:** 2026-12-16 16:24:32 +05:30
**Result:** **BLOCKED — no new APK was built.**

## Why the build stopped

The mobile app has no staging API configuration. `src/constants/api.ts` hardcodes `https://smriticare-api.duckdns.org` for non-development builds; development builds use emulator/localhost URLs. There is no mobile staging base URL or build flavor. Because staging verification is pending, producing an installable APK would either require targeting production or use a localhost/development-server endpoint. Neither is a safe standalone internal QA configuration under the requested rules.

The current React Native Gradle plugin marks `debug` and `debugOptimized` as debuggable variants by default and skips bundling the JavaScript bundle/assets for those variants. Therefore a plain `assembleDebug` APK would require Metro and would not meet the standalone APK requirement. I did not change the build configuration or attempt an alternative variant without a safe staging API target.

## Inspected Android configuration

| Item | Result |
|---|---|
| Application ID / package ID | `com.kashif00.SmritiCare` |
| Current app version | `1.4` |
| Current version code | `5` |
| Minimum SDK | 24 |
| Target SDK | 36 |
| Release signing | Uses Gradle upload-signing properties when configured; release key was not used or changed |
| Debug signing | Gradle debug signing config uses `android/app/debug.keystore`; the file exists |
| Expected debug APK | Not present before this task and not generated |
| API environment for release build | Production URL is hardcoded; no staging URL/configuration exists |

The debug keystore file was only checked for existence. No keystore was created, replaced, or modified. No signing operation was performed.

An APK signed with the debug certificate would not update an already-installed production-signed SmritiCare APK, even with the same package ID and version code. Treat a future debug-signed QA build as a clean-install test artifact; do not uninstall an app with data you need to keep.

## Existing APKs preserved

Both existing APKs remain untouched. Android SDK `aapt` and `apksigner` verified their metadata/signatures:

| File | Size | Package | Version | Signing certificate SHA-256 | APK SHA-256 |
|---|---:|---|---|---|---|
| `SmritiCare_Latest_Release.apk` | 75,554,520 bytes | `com.kashif00.SmritiCare` | 1.4 (5) | `09161006f60ce63e6d67c56e7d8f778a2d8a54501cf0a08489053e2ed067468c` | `BC494C3574ECE2B51A49D44122A84B5257434991882DD0835AA9616DFBE4690A` |
| `SmritiCare_v1.3_Release.apk` | 75,549,868 bytes | `com.kashif00.SmritiCare` | 1.3 (4) | `09161006f60ce63e6d67c56e7d8f778a2d8a54501cf0a08489053e2ed067468c` | `CB5000885BD555C6F820A5C4F5A30475E94C57564823BF5E569626156A8C018F` |

The two existing APKs have the same signing certificate. No new APK exists to compare against it.

## Build output

| Field | Result |
|---|---|
| Build type | Not built |
| New APK location | None |
| New APK size / SHA-256 | Not applicable |
| New APK package/version | Not applicable; expected project values are package `com.kashif00.SmritiCare`, version `1.4` (5) |
| Signature verification | Not performed; no new APK |
| JavaScript bundle verification | Not performed; no new APK |
| Build logs / errors | Gradle build was not started; no build result to report |
| Physical-device install test | Not performed; no device has been verified |

## Needed to proceed

Provide/configure a dedicated staging HTTPS API URL and authorize adding a build-time mobile API setting that selects that staging URL for an internal QA variant. The setting must fail closed if missing and must not silently fall back to production or localhost. After that, build a non-debuggable internal QA variant signed with the existing debug key so React Native bundles JavaScript into the standalone APK. No production release signing key is needed for that internal build.

No source changes, migrations, deployments, patient-data changes, commits, pushes, or APK modifications were made for this blocked build request. This report is the only new artifact from the inspection.
