# Android Release Signing Report

**Date:** 2026-12-16

## Existing signing identity

- Keystore found: `D:\.gradle\smriticare-upload.keystore`.
- Configured alias: `smriticare-upload`.
- The keystore is valid and the existing `MYAPP_UPLOAD_*` properties are configured in `D:\.gradle\gradle.properties`. Passwords are omitted.
- Release Gradle signing uses those private properties. Debug signing remains separate.
- The prior APK (`com.kashif00.SmritiCare`, version code 3) and the existing keystore were checked before cleaning. Both had certificate SHA-256 `09161006f60ce63e6d67c56e7d8f778a2d8a54501cf0a08489053e2ed067468c`.
- Before `clean`, the prior APK was copied to a temporary path and the copy's SHA-256 was verified. After the environment changed, that temporary path was no longer reachable; `clean` removed the old build-output APK. The previous APK binary is therefore not retained in the current workspace. Its signer fingerprint was recorded before cleaning and compared with the new APK.
- New APK certificate SHA-256 is the same. **Signing identity matches**, so the APK meets Android's signature requirement for an in-place update. Physical installation was not tested.
- The original keystore and credentials were not changed. No credentials are in the Git worktree.

## New release APK

- Build: `gradlew.bat clean assembleRelease` — **BUILD SUCCESSFUL**.
- APK: `release-archive/v1.3/SmritiCare_v1.3_Release.apk`.
- Size: 75,549,868 bytes (about 72.0 MiB / 75.5 MB).
- Package: `com.kashif00.SmritiCare`.
- Version: `1.3`, code `4` (previous inspected version: `1.2`, code `3`).
- APK Signature Scheme v2 verification: **passed**, one signer.
- JavaScript bundle: present.
- Production API URL `https://smriticare-api.duckdns.org`: present in the bundled JavaScript.
- SHA-256 of final APK: `CB5000885BD555C6F820A5C4F5A30475E94C57564823BF5E569626156A8C018F`.

## Limitations

- No Android device was available to ADB, so installing over an existing device installation was not tested.
- Gradle/native dependency deprecation warnings appeared; the build completed successfully.
- Backend changes from this work have not been deployed to EC2.


## Repository archive update

The v1.3 APK described in this historical signing report is now stored at `release-archive/v1.3/SmritiCare_v1.3_Release.apk`; its checksum is unchanged.
