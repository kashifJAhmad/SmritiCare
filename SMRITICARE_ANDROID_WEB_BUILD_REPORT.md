# SmritiCare Android and Web Build Report

**Build date:** 2026-12-16  
**Repository branch:** `main`  
**Source commit at build start:** `a33d76ba1b0b0019dd6b98b23ed188273d13c7bb`

## Repository state and scope

- Android application: repository root with native project in `android/`.
- Web application: `web/` (React, Vite, TypeScript).
- Backend: `backend/` (Node.js, Express, TypeScript, Prisma).
- Android package ID: `com.kashif00.SmritiCare`.
- Existing APKs were inventoried before building and left untouched.
- Existing uncommitted source and report changes were preserved. No commit, push, deployment, backend restart, migration, or production data operation was performed.
- The build used the already-configured release signing key and private Gradle properties. No signing credentials are included in this report.

## Android release build

| Check | Result |
|---|---|
| Gradle release build | **PASSED** (`assembleRelease`, exit code 0) |
| Standalone JavaScript bundle | **PASSED**; `assets/index.android.bundle` is in the APK |
| Production API URL | **PASSED**; HTTPS API origin is embedded, emulator localhost URL is absent |
| Package ID | `com.kashif00.SmritiCare` |
| Version name / code | `1.5.1` / `7` |
| APK signature | **PASSED**; APK Signature Scheme v2 verified |
| Signing identity comparison | **PASSED**; new APK SHA-256 certificate fingerprint matches the existing `SmritiCare_Updated_Release_v1.5.1.apk` and existing Gradle release APK |
| Device installation | **NOT TESTED**; `adb devices` returned no connected devices |

New APK:

`release-artifacts/SmritiCare_Android_Release_Build_2026-12-16.apk`

- Size: 75,629,888 bytes (about 72.1 MiB).
- SHA-256: `C6E5BB53EF1123FF73548340ABE368D32C268F5E2F45F2C51A9787EC45B4BD23`.
- Certificate SHA-256: `09161006f60ce63e6d67c56e7d8f778a2d8a54501cf0a08489053e2ed067468c`.
- Previous APKs and the pre-existing `android/app/build/outputs/apk/release/app-release.apk` were preserved. The new build used a separate filename.

The new APK has the same version name and version code as the existing v1.5.1 APK. The package ID and signer match, but installation/update was not verified on a device. If distributing this as a numbered app update, increment `versionCode` and `versionName` in a separately reviewed change before rebuilding.

## Web production build

| Check | Result |
|---|---|
| Web TypeScript check | **PASSED** (`npm run typecheck`) |
| Vite production build | **PASSED** (`npm run build`) |
| Output directory | `web/dist/` |
| API URL in output | **PASSED**; build-time HTTPS API origin appears in the production JavaScript bundle |
| SPA route fallback | **PRESENT** in `web/vercel.json` |
| Deployment | **NOT PERFORMED** |

Because the checkout had no local web environment file, `VITE_API_BASE_URL=https://smriticare-api.duckdns.org` was supplied to the build process only. No environment file was created or changed.

## Other checks

- Mobile TypeScript check: **PASSED** (`npx tsc --noEmit`).
- Mobile Jest: **PASSED**, 5 suites and 13 tests.
- Backend tests/build: **PASSED** (`npm test`), including Prisma Client generation, TypeScript compilation, and configured backend test suites. These tests use mocks where S3 is involved; they do not prove live AWS or production API behavior.
- Physical Android feature testing: **NOT TESTED**. ADB started, but no device was connected/authorized.
- APK merged manifest includes Internet, camera, foreground/background location, notifications, exact alarms, and other app permissions. Runtime permission flows and actual device behavior were not verified by this build.

## Warnings and build history

- Android tooling emitted an SDK XML compatibility warning: the installed processor understands XML versions through 3, while an SDK file uses version 4.
- Gradle reported deprecated features that may be incompatible with Gradle 10.
- Metro emitted terminal color-variable warnings; bundle generation completed successfully.
- Two preliminary Gradle attempts to isolate the APK filename failed during configuration. The final filename-specific build completed successfully; no existing APK was overwritten.

## Backend compatibility limits

The mobile API configuration statically validates and embeds the HTTPS production origin. The web build was explicitly given the same HTTPS origin. This verifies build configuration, not successful live authentication, media upload/download, caregiver authorization, synchronization, or production API behavior. Those require separate authorized integration and device tests.

## Final status

- Android signed release artifact: **BUILT AND STATICALLY VERIFIED**.
- Web production artifact: **BUILT AND STATICALLY VERIFIED**.
- Production readiness and physical-device verification: **NOT ESTABLISHED BY BUILD RESULTS**.
- Git commit/push and Vercel deployment: **NOT PERFORMED**.
