# SmritiCare UI Fix Report

Date: 2026-12-12

## Changes made

- Added Android Gradle font-copy configuration for the existing Material Icons and Ionicons fonts. The release APK now contains both font files.
- Added `src/components/PatientBottomNav.tsx` and reused it on the patient Home, Games, Schedule, and Memories screens. Tabs use Material Icons, selected state, screen-reader labels, and consistent sizing.
- Replaced emoji navigation symbols and corrupted Memory/Schedule strings with readable labels and vector icons.
- Standardized patient screen safe-area handling, floating Quick Assist offsets, footer clearance, and Memory form keyboard behavior.
- Changed Memory photo-picker compatibility results to retain MIME type and filename. The upload now sends a matching JPG/PNG/WEBP MIME type and extension and rejects unsupported declared image types.
- Added submit locks to patient login and signup to prevent duplicate requests on rapid taps.
- Replaced unbundled caregiver-notes font-family names with Android system sans-serif while preserving native iOS font selection.
- Removed an unused auth-storage import that caused the repository lint command to fail.

## Files changed by this work

- `android/app/build.gradle`
- `src/components/PatientBottomNav.tsx` (new)
- `src/screens/auth/LoginScreen.tsx`
- `src/screens/auth/SignupScreen.tsx`
- `src/screens/caregiver/CaregiverNotesScreen.tsx`
- `src/screens/games/GamesScreen.tsx`
- `src/screens/home/HomeScreen.tsx`
- `src/screens/memories/MemoryScreen.tsx`
- `src/screens/reminders/ScheduleScreen.tsx`
- `src/services/auth.ts`
- `src/utils/imagePickerCompat.ts`

`src/constants/api.ts` had a pre-existing local change before this work. It was not edited as part of these fixes. No backend source, database schema, migrations, production records, or S3 objects were changed.

## Release artifact

- Build: successful with the existing release signing configuration.
- Package ID: `com.kashif00.SmritiCare`.
- APK verification: `apksigner verify --verbose` passed; APK Signature Scheme v2 verified with one signer.
- The APK includes the JavaScript bundle, the HTTPS production API origin, and both vector-icon font files.
- Launcher icon configuration and source icon assets were not changed.
- Physical-device installation and comparison against the currently installed signer were not possible because ADB could not start.
