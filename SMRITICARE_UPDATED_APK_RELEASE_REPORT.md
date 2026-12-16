# SmritiCare Release Build Report

- Build: Android release APK, version 1.5.1 (versionCode 7).
- Package: com.kashif00.SmritiCare.
- Artifact: $artifact.
- Size: 75629888 bytes.
- SHA-256: $sha.
- JavaScript bundle: verified at ssets/index.android.bundle.
- APK signature: verified; certificate matches the preserved current release APK, so update signing identity is preserved.
- Tests: mobile Jest 5 suites / 13 tests passed; mobile TypeScript check passed; backend test suite passed; Android clean and :app:assembleRelease passed.
- Existing root APKs and previous v1.5 artifact were preserved; Gradle's standard release output was restored to its prior bytes after copying the new APK.
- The APK is local only and excluded from Git.
- Not verified: installation on a physical phone, camera/gallery native behavior, production DB migration, or live backend deployment.
