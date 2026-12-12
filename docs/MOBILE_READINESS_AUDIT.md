# SmritiCare Mobile Readiness Audit (Phase 0)

**Date:** 2026-12-11  
**Target Platform:** Android (React Native CLI 0.86.3, React 19.2.3, TypeScript 5.8.3)  
**Target Package ID:** `com.kashif00.SmritiCare`  
**Target App Name:** `SmritiCare`

---

## 1. Executive Summary

SmritiCare has a substantial codebase already implemented across both the React Native mobile client (`src/`) and the Node.js/Express 5/Prisma 7 backend (`backend/`). TypeScript type-checking (`npx tsc --noEmit`) currently passes with 0 errors, and the backend unit tests (`npm --prefix backend test`) pass.

However, the project is **not yet ready for Android release**. Key gaps include:
1. **Android Identity & Configuration Mismatch:** `android/app/build.gradle` uses `com.smriticarenativetemplate` instead of `com.kashif00.SmritiCare`, and `strings.xml` uses `SmritiCareNativeTemplate` instead of `SmritiCare`. Legacy Expo artifacts (`app.json`, `eas.json`, `.expo`) are still present.
2. **Production API URL Crash Risk:** `src/constants/api.ts` reads `process.env.EXPO_PUBLIC_API_BASE_URL`, which is not inlined by React Native CLI's default Babel config (`babel.config.js`), causing `getProductionApiBaseUrl()` to throw at startup in release builds.
3. **Unencrypted Token Storage:** `src/services/authStorage.ts` stores JWT tokens in plain `AsyncStorage` instead of Android Keystore-backed secure storage.
4. **Zero Mobile Automated Tests:** `npm test` reports `No tests found` (only one standalone `.cjs` test exists in `src/services/profileImageUploadRecovery.test.cjs` not picked up by Jest).
5. **Unverified Native Android Build & Device Integrations:** Debug APK and Release AAB have not been generated or verified yet.

**Estimated Overall Readiness:** **~45%**

---

## 2. Completed Features (Code Implemented)

- **Mobile Core & Navigation:** `App.tsx`, `src/screens/`, `src/components/`, `src/theme/`
- **Local Database & Offline Layer:** `src/database/sqlite.ts` (using `react-native-nitro-sqlite`), `src/database/schema.ts`, `src/database/repositories/`
- **Offline Sync & Network Monitoring:** `src/services/syncManager.ts`, `src/services/networkMonitor.ts`
- **API & Auth Services:** `src/services/api.ts`, `src/services/auth.ts`, `src/services/authStorage.ts`, `src/services/profile.service.ts`
- **Notifications:** `src/services/notifications.ts` (`@notifee/react-native`)
- **Backend:** Express 5 + TypeScript + Prisma 7 + PostgreSQL + AWS S3 (`backend/src/`), with passing unit tests for storage, memory deletion, profile image, and CORS.

---

## 3. Incomplete Features & Existing Bugs

| Area | Finding | Severity |
|---|---|---|
| **Android Package & Name** | `android/app/build.gradle` has `applicationId "com.smriticarenativetemplate"` and `namespace "com.smriticarenativetemplate"`. `strings.xml` has `SmritiCareNativeTemplate`. | **Critical** |
| **Production API URL** | `src/constants/api.ts` relies on `process.env.EXPO_PUBLIC_API_BASE_URL` which is undefined in RN CLI release builds without Babel env inlining, causing a fatal startup error. | **Critical** |
| **Auth Token Security** | `src/services/authStorage.ts` stores JWT in unencrypted `AsyncStorage`. | **High** |
| **Mobile Test Suite** | `npm test` finds 0 Jest tests. | **High** |
| **Legacy Expo Artifacts** | `app.json`, `eas.json`, `.expo/` remain in root; `app.json` lists Expo plugins not used by RN CLI. | **Medium** |
| **Android Permissions** | `AndroidManifest.xml` has `INTERNET`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION`, `POST_NOTIFICATIONS`, but lacks `CAMERA` / media permissions if needed by `react-native-image-picker` or `SCHEDULE_EXACT_ALARM` / `RECEIVE_BOOT_COMPLETED` for reliable reminders. | **Medium** |

---

## 4. Build Compatibility Assessment

- **React Native:** `0.86.3` with `react` `19.2.3`
- **Gradle Wrapper:** `gradle-9.3.1-bin.zip`
- **Android SDK (`android/build.gradle`):** `compileSdkVersion = 36`, `targetSdkVersion = 36`, `minSdkVersion = 24`, `buildToolsVersion = "36.0.0"`, `ndkVersion = "27.1.12297006"`, `kotlinVersion = "2.1.20"`
- **Native Modules to Verify in Gradle Build:**
  - `react-native-nitro-modules` (`^0.37.1`)
  - `react-native-nitro-sqlite` (`^10.2.0`)
  - `react-native-nitro-sound` (`^0.2.20`)
  - `@notifee/react-native` (`^9.1.8`)
  - `@react-native-voice/voice` (`^3.2.4`)
  - `react-native-geolocation-service` (`^5.3.1`)
  - `react-native-image-picker` (`^8.3.0`)
  - `@react-native-community/netinfo` (`^12.0.1`)
  - `@react-native-async-storage/async-storage` (`^3.1.1`)
  - `react-native-fs` (`^2.20.0`)
  - `react-native-safe-area-context` (`^5.5.2`)
  - `react-native-vector-icons` (`^10.3.0`)

---

## 5. Testing Requirements

1. **Android Build Verification:** Compile `assembleDebug` (`app-debug.apk`) and `bundleRelease` (`app-release.aab`).
2. **Unit & Integration Tests:** Add Jest tests for auth storage, API client, SQLite repositories, sync queue, and emergency/notification logic.
3. **Backend & API Verification:** Verify `/api/health`, `/api/auth`, `/api/sync`, `/api/alerts`, etc.
4. **Device Testing:** Test on Android Emulator and physical Android device (permissions, offline sync, notifications, SOS).

---

## 6. Next Steps (Phase 1)

Proceed to **Phase 1: Android Build and Application Stability**:
- Update `applicationId` and `namespace` to `com.kashif00.SmritiCare` (and update `MainActivity.kt` / `MainApplication.kt` package if needed).
- Update `app_name` in `strings.xml` to `SmritiCare`.
- Run `./gradlew assembleDebug` to verify native module compilation and resolve any Gradle/native issues.
