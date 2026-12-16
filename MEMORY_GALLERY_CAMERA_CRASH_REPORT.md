# Memory Gallery / Camera Crash Report

**Status:** **BLOCKED — native crash root cause not proven; physical reproduction and Logcat are unavailable.**

## Investigation findings

- The app uses the existing `react-native-image-picker` version 8.3.0 through `src/utils/imagePickerCompat.ts`.
- The gallery call uses the Android system photo picker through `launchImageLibrary`; it does not request broad photo-library access.
- Camera flow requests Android `CAMERA` runtime permission before calling `launchCamera`.
- `CAMERA` is present in the app manifest. The merged release manifest contains the image picker's non-exported `ImagePickerProvider` with the package-specific authority.
- The image-picker module is autolinked and was compiled as part of the Android release Kotlin compile. Release minification is disabled.
- The memory screen handles a cancelled picker and catches JavaScript promise errors. Those handlers cannot catch a fatal Android process/native crash.

These checks make a missing dependency, manifest camera permission, or missing FileProvider declaration less likely, but they do not identify what caused the phone to exit. The ADB server now starts, but `adb devices -l` reports no connected device. Therefore there is no device Logcat evidence, and Gallery, Camera, photo preview, upload, and app restart were not physically tested.

## Changes and tests

- No production picker or memory-upload behavior was changed because there is no proven native root cause to fix safely.
- Added unit tests for picker cancellation, gallery permission behavior, camera permission denial and camera cancellation. These validate the JavaScript compatibility wrapper only; they do not prove native Android stability.
- Jest: **PASSED**, 5 suites / 13 tests.
- Android Kotlin compilation: **PASSED**.
- Physical Gallery/Camera run and Logcat analysis: **NOT TESTED**.

## Required device evidence

Connect and authorize the affected Android phone with USB debugging enabled, then run in PowerShell:

```powershell
& "$env:ANDROID_HOME\platform-tools\adb.exe" devices -l
& "$env:ANDROID_HOME\platform-tools\adb.exe" logcat -c
```

Reproduce Gallery or Camera once, then capture the crash details:

```powershell
& "$env:ANDROID_HOME\platform-tools\adb.exe" logcat -d -v time | Select-String -Pattern 'FATAL EXCEPTION|AndroidRuntime|ReactNativeJS|SecurityException|ActivityNotFoundException|ImagePicker|FileProvider'
```

The crash stack and Android version/model are needed before a native fix can be attributed to a cause. Do not treat this issue as fixed until the affected action is reproduced successfully on the phone and its memory upload/retrieval flow is checked.
