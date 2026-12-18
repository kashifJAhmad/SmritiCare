# SmritiCare Gallery and Camera Fix Report

**Date:** 2026-12-16  
**Android device:** Vivo 1938 (`vivo_1938`)  
**Package:** `com.kashif00.SmritiCare`

## Root cause

The confirmed native crash was caused by the JavaScript compatibility wrapper passing `maxWidth` and `maxHeight` as `undefined` when callers omitted them. It also left out other entries that `react-native-image-picker` 8.3.0's Android `Options` constructor reads without checking whether the keys exist. Gallery and camera therefore both threw `NoSuchKeyException: maxHeight` before launching.

The installed dependency is `react-native-image-picker` **8.3.0**. Its installed TypeScript declarations and Android `Options.java` were inspected. All JavaScript invocations of `launchImageLibrary()` and `launchCamera()` go through `src/utils/imagePickerCompat.ts`.

## Fix implemented

The shared wrapper now sends a complete options map for both native methods, including `mediaType`, `restrictMimeTypes`, `selectionLimit`, `includeBase64`, `includeExtra`, `videoQuality`, `assetRepresentationMode`, `cameraType`, `quality`, `maxWidth`, `maxHeight`, `saveToPhotos`, and `durationLimit`. Dimensions have a safe 2048-pixel default; quality is clamped to the supported 0–1 range.

Picker cancellation returns a normal cancelled result. Native picker errors, denied camera permission, unavailable camera, and missing image URIs become safe, user-facing errors instead of uncaught exceptions. Selected asset URI, MIME type, filename, and size continue through the existing preview/upload path. Existing upload and storage behavior was not changed.

Unsupported Expo-style option names were removed from three callers because the compatibility wrapper did not consume them.

### Files changed for this fix

- `src/utils/imagePickerCompat.ts`
- `src/utils/__tests__/imagePickerCompat.test.ts`
- `src/screens/memories/MemoryScreen.tsx`
- `src/screens/profile/ProfileScreen.tsx`
- `src/screens/caregiver/CaregiverProfileScreen.tsx`

No native library, backend, database, AWS configuration, package identity, or persistent Gradle signing configuration was changed.

## Automated verification

| Check | Result |
|---|---|
| `npx tsc --noEmit` | **PASSED** |
| `npm test -- --runInBand` | **PASSED** — 5 suites, 19 tests |
| Debug Android Gradle build | **PASSED** — `assembleDebug` |
| Embedded JS bundle | **PASSED** — `assets/index.android.bundle` present (2,027,904 bytes) |
| Package/version | **PASSED** — `com.kashif00.SmritiCare`, version code 7, version 1.5.1 |
| APK signature | **PASSED** — v2 signature valid; SHA-256 signer matches the installed release certificate |
| In-place install | **PASSED** — Android `adb install -r` returned `Success`; no uninstall or app-data clear was performed |
| App launch | **PASSED** — process remained alive and showed the sign-in screen; no picker was launched |

The build emitted an Android SDK XML tooling-version warning and Gradle deprecation warnings. The build completed successfully.

## Physical-device verification

The Vivo device was detected and authorized. The bundled debug variant was installed in place and launched. The app showed **Welcome Back / Sign In**, so there was no authenticated session available to reach the Memories screen.

| Physical test | Result |
|---|---|
| Install update without uninstalling/clearing data | **PASSED** |
| App launch without immediate process crash | **PASSED** |
| Open Gallery from Memories | **BLOCKED** — Memories could not be reached without signing in |
| Select/cancel Gallery | **NOT TESTED** |
| Open Camera from Memories | **BLOCKED** — Memories could not be reached without signing in |
| Capture/cancel Camera | **NOT TESTED** |
| Image preview | **NOT TESTED** |
| Memory upload and retrieval | **NOT TESTED** — no staging/test account or test backend was provided; no production patient record was changed |
| Fresh picker-specific Logcat verification | **NOT TESTED** — neither picker was opened |

The successful install verifies that the debug APK used the same certificate as the installed app. It does not prove the Gallery or Camera flow is fixed on the phone. No `NoSuchKeyException` was observed during launch; the original failure path was not exercised.

## Debug APK

Built artifact:

`android/app/build/outputs/apk/debug/app-debug.apk`

This debug build has an embedded JavaScript bundle and is signed with the existing release key only for the authorized in-place device test. The temporary Gradle change used for this build was restored; the checked-in debug signing configuration remains unchanged. The APK is not a release candidate.

## Release status and remaining steps

**Release APK: BLOCKED.** The requested release build/version increment from code 7 to code 8 was conditional on successful physical Gallery and Camera tests. Those tests could not be reached because the installed app was at sign-in. No version or release APK was changed or generated.

To finish device verification safely, provide a staging backend and a dedicated test patient account, sign into the installed test build, then exercise Gallery selection/cancellation and Camera capture/cancellation without saving to production. With successful picker and preview checks, collect fresh AndroidRuntime/ReactNativeJS Logcat and proceed to the code 8 release build using the existing signing key.

No commit, push, deployment, production database change, or AWS change was performed.
