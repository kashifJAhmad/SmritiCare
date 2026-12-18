# SmritiCare Release Report

**Build date:** 2026-12-16 00:15 Asia/Kolkata
**Repository:** `main`, source HEAD `6ab5097` with uncommitted working-tree changes
**Release:** `1.3` (`versionCode` 4)
**Package:** `com.kashif00.SmritiCare`

## Release artifact

- [Download the signed APK](./release-archive/v1.3/SmritiCare_v1.3_Release.apk) — 75,549,868 bytes (about 72.0 MiB / 75.5 MB).
- APK Signature Scheme v2 verification passed.
- The certificate matches the previous inspected v1.2 APK and the existing `smriticare-upload` key: `09161006f60ce63e6d67c56e7d8f778a2d8a54501cf0a08489053e2ed067468c`.
- Package ID is unchanged and the version code increased from 3 to 4. It meets Android's signing and version requirements for an in-place update. An actual device install was not performed.
- The JavaScript bundle is present, and it contains `https://smriticare-api.duckdns.org`.
- Before `clean`, the prior APK was copied to a temporary path and its hash verified. That temporary path became unreachable after the build environment changed, while `clean` removed the old build-output APK. The prior APK binary is not retained in this workspace. Its signer fingerprint was recorded before cleaning and compared with the new APK; copies already installed or shared are unaffected.

## Improvements included

- Included the existing offline-first changes already in the worktree: local SQLite-backed patient tasks, game results/cognitive scores, profiles, alerts and text memories; per-account cached GET responses; and queued sync for entities supported by the backend.
- Added capped exponential retry delay for queued sync failures. The Offline screen's manual retry bypasses that delay.
- Added local ownership checks before server cache upserts so one account's IDs cannot overwrite another account's local cached task, memory, game score, cognitive score, or alert.
- Patient reminders are now rescheduled from local task rows when Schedule opens, even if the server cannot be reached.
- Tightened backend offline-push ownership: game results, cognitive scores and tasks cannot be updated by another account using a guessed record ID; alerts go through the existing role and caregiver relationship checks.
- Added backend regression coverage for cross-account task, game-result and cognitive-score sync updates.
- Preserved app name, package ID, branding, release key, production API configuration and database schema. No production records, S3 objects, or EC2 configuration were changed.

## Offline coverage and remaining limits

Available offline, based on implemented local storage paths: bundled cognitive games and local scores; previously cached profile and supported profile edits; patient tasks/reminders; text memories; and previously synchronized/cached records. Pending supported changes retry when connectivity returns.

This is **not full offline access to every service**:

- Photo and voice memories are still uploaded directly; there is no durable local media outbox or offline playback cache. They require connectivity to reach S3.
- New registration, fresh login, AI services, remote SOS delivery, live location sharing, cloud backup, and remote caregiver changes require internet. Cached caregiver/contact information is not a substitute for current server data.
- SQLite and AsyncStorage are not encrypted by this implementation. Do not treat local cached medical information as encrypted.
- Last successful sync time and per-operation error details are not persisted/displayed.
- The backend ownership fix is in this repository only. It must be deployed to EC2 before that server-side protection is active in production.

## Verification results

| Check | Result |
|---|---|
| Mobile TypeScript (`npx tsc --noEmit`) | PASS |
| Mobile Jest (`npm test -- --runInBand`) | PASS — 1 suite, 2 tests |
| Backend test command (`npm test`) | PASS — build and existing suites plus new sync ownership regression |
| Mobile ESLint (`npm run lint`) | PASS — 0 errors, 43 existing warnings |
| `git diff --check` | PASS — only line-ending notices |
| Android clean release build | PASS — Gradle `BUILD SUCCESSFUL` |
| APK signature / package / version / JS bundle / API URL | PASS |
| Production health and readiness endpoints | NOT VERIFIED — this machine could not resolve `smriticare-api.duckdns.org` during this run |
| Physical Android update install / airplane-mode QA | NOT TESTED — no device was available to ADB |
| Production signup, data writes, media/S3 behavior | NOT TESTED — no production credentials or test records were used |

The build emitted deprecation warnings from Gradle and native dependencies, but no build errors. No database migration, backend restart, or deployment was run. No commit or push was made.

## Changed files

Offline/app source changes: `App.tsx`, `src/components/SyncStatusBadge.tsx`, `src/database/repositories/{alertRepository,gameRepository,memoryRepository,profileRepository,taskRepository}.ts`, `src/screens/OfflineScreen.tsx`, caregiver/home/memory/profile/reminder screens, `src/services/{networkMonitor,offlineApi,profile.service,syncManager}.ts`.

Release/backend changes: `android/app/build.gradle`, `backend/package.json`, `backend/src/services/sync.service.ts`, `backend/tests/syncOwnership.test.cjs`.

Audit and release docs: `INITIAL_PROJECT_AUDIT.md`, `ANDROID_RELEASE_SIGNING_REPORT.md`, this report, `SmritiCare_Installation_Guide.md`, and `RELEASE_CHANGELOG.md`.
