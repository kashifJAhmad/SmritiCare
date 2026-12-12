# SmritiCare Mobile QA Report

Date: 2026-12-12

## Automated checks

| Check | Result | Evidence |
|---|---|---|
| TypeScript | PASS | `npx tsc --noEmit` exited successfully. |
| Jest | PASS | 1 suite, 2 auth-storage tests passed. |
| ESLint | PASS with warnings | 0 errors and 41 warnings remain across the repository. |
| Android release build | PASS | `gradlew assembleRelease` completed successfully. |
| APK signature | PASS | `apksigner verify --verbose` verified the APK using v2 signing; one signer. |
| Package ID | PASS | APK manifest reports `com.kashif00.SmritiCare`. |
| JavaScript bundle | PASS | `assets/index.android.bundle` is present. |
| Production API setting | PASS | The bundle contains the configured HTTPS production API origin. |
| Vector icon fonts | PASS | `MaterialIcons.ttf` and `Ionicons.ttf` are present in APK assets. |
| Icon-name audit | PASS | All literal Material Icons and Ionicons names used in source exist in their installed glyph maps. |
| Mojibake scan | PASS | No replacement/mojibake sequences were found in `src`; remaining game emojis are intentional symbols. |
| Launcher icon | PASS | The manifest still references `@mipmap/ic_launcher`; the APK reports an application icon resource. |
| Physical device | NOT TESTED | `adb devices -l` failed because the ADB daemon could not start. |

## APK

- Output: `android/app/build/outputs/apk/release/app-release.apk`
- Size: 75,500,600 bytes
- SHA-256: `7684CCF8A2B3C87062119EBD49097D626BC6648E791C100E18147CC180C85922`
- Version: `1.0` (version code `1`)
- Signing key file was not changed. Device signer compatibility could not be compared without ADB access.

## Manual and production checks still required

These actions were not performed because they require an available Android device and/or would create production data:

- Patient signup, login, token persistence after restart, and logout through the installed app.
- Creating and retrieving text, photo, and voice memories through the production API and private S3 bucket.
- Visual verification of the patient and caregiver dashboards, profile, schedule, games, Medical Help, Cognitive Score, and caregiver screens on different Android sizes.
- Keyboard behavior, font scaling, touch targets, TalkBack labels, and scroll behavior on a physical device.
- Production API health was not re-requested during this mobile-source pass; prior successful results were supplied by the user.

No production users, memories, database records, or S3 objects were created, deleted, or changed. No schema or backend changes were made.

## Remaining notes

- The requested screenshots were referenced but were not available as inspectable files in the workspace, so pixel-level comparison remains outstanding.
- ESLint reports 41 warnings in existing application code; the command exits successfully with no errors.
- The APK was built and signature-verified, but install/upgrade behavior on the user's phone still needs a manual check because ADB is unavailable here.
