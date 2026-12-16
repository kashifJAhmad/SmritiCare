# SmritiCare Initial Project Audit

**Audit date:** 2026-12-15
**Repository branch / HEAD:** `main` / `6ab5097`
**Working tree:** contains uncommitted offline/sync changes and audit/release documentation. No files were committed or pushed during this audit.

## Project identity and architecture

- Existing React Native CLI app: React Native 0.86.3, React 19, TypeScript. It is not an Expo managed app.
- Android package ID: `com.kashif00.SmritiCare`; inspected prior APK is `1.2` / version code `3`. The release candidate is being incremented to `1.3` / version code `4`.
- Express + Prisma backend is in `backend/`; PostgreSQL migration history is separated from the legacy MariaDB history.
- Existing production API is configured as `https://smriticare-api.duckdns.org` for release builds.
- Private S3 integration is implemented by the backend through the AWS SDK default credentials chain.
- Android release signing is configured through private Gradle properties outside the repository.

## Existing capabilities confirmed by source inspection

| Area | Status and evidence |
|---|---|
| Local database | Native SQLite (`smriticare.db`) stores profiles, tasks, text memories, game results, cognitive scores, alerts, and a sync queue. The non-native fallback uses AsyncStorage. SQLite has no encryption configuration; this audit does not describe it as encrypted. |
| Games | Game content is bundled in the app; game screens save game and cognitive scores locally and queue supported results for sync. These games can run without a backend request. |
| Patient tasks/reminders | Patient task create, complete, and delete paths use local SQLite plus the queue. Notifee schedules local notifications. This update also restores future reminders from SQLite on schedule-screen startup, including while offline. |
| Text memories | Create, edit, and delete use local SQLite and supported sync operations. |
| Profile | Profile cache and offline profile updates are implemented through SQLite and the sync queue. Existing auth session restoration is available when the stored token/session remains valid locally. |
| Read cache | `src/services/offlineApi.ts` caches successful authenticated backend GET responses in AsyncStorage per user. It is a secondary response cache, not a substitute for domain repositories. It excludes auth and location endpoints. |
| Alerts | Alert status changes have local repository/queue support. Previously synchronized alerts can be read locally. |
| Sync API | `/api/sync/push` and `/api/sync/pull` exist. The backend supports `GAME_RESULT`, `COGNITIVE_SCORE`, `MEMORY`, `TASK`, `PROFILE`, and `ALERT`. |
| Media | Memory photo/voice and profile-photo uploads use multipart HTTP requests to the backend and S3. The local memory schema stores remote URL/key fields only; there is no durable local media outbox or local media path column. These uploads cannot currently be deferred safely until connectivity returns. |
| Emergency contacts | Online REST endpoints and a response cache exist, but local create/update/delete operations are not part of the sync protocol. |
| Caregiver features | Screens call caregiver, patient task, location, alert, and contact APIs. Some GET results can be served from the authenticated response cache. Caregiver task and connection/contact mutations are not locally queued through the backend sync protocol. |
| External services | AI, cloud upload, live location sharing, remote SOS delivery, registration, and server authentication inherently require connectivity. The UI must state this clearly and must not report them as completed offline. |

## Findings requiring attention before a production release

1. **Offline sync retries and status remain limited.** This update adds capped exponential retry backoff and a manual retry override. Last successful sync time is not persisted, and the UI does not show per-item errors or durable progress.
2. **Media has no durable offline queue.** A camera/gallery URI or recorder URI is uploaded directly. If offline or the app closes, the file and memory metadata are not saved as a durable pending-media operation. Signed S3 URLs are temporary and do not provide offline playback.
3. **Some offline behavior is read-only.** Cached caregiver and contact data is stale, read-only data; task/contact/connection mutations made in caregiver views cannot safely be replayed yet. Patient task offline support is separate and local.
4. **Reminder restoration was addressed.** `ScheduleScreen` now reschedules notifications from local tasks before attempting a remote fetch. Actual device delivery still depends on Android notification/alarm settings.
5. **Sync ownership checks were fixed and tested in source.** Task, game-result, and cognitive-score updates reject foreign-owner IDs; alert updates use the existing relationship-aware alert service. This backend change is not deployed to EC2 from this workspace.
6. **Automated offline UI/database coverage remains limited.** Mobile Jest still covers auth storage only. A backend regression test checks cross-account sync rejection; offline airplane-mode behavior and notification delivery were not device-tested.
7. **Local sensitive storage is not encrypted.** JWTs and cached data use AsyncStorage; local DB uses SQLite without encryption. Keep this limitation explicit and avoid logging tokens or sensitive payloads.

## Existing release artifact and signing

- At initial inspection, `android/app/build/outputs/apk/release/app-release.apk` existed (about 75.5 MB), package ID `com.kashif00.SmritiCare`, version `1.2` / code `3`. The subsequent requested clean release build removed that old build-output file. The new v1.3 artifact is at the project root; see `ANDROID_RELEASE_SIGNING_REPORT.md` for the prior APK retention caveat.
- It contains `assets/index.android.bundle` and the production API URL.
- Its APK Signature Scheme v2 SHA-256 signer fingerprint is `09161006f60ce63e6d67c56e7d8f778a2d8a54501cf0a08489053e2ed067468c`.
- The key at `D:\.gradle\smriticare-upload.keystore`, alias `smriticare-upload`, has the same fingerprint; the four signing properties are configured in `D:\.gradle\gradle.properties`. No signing secrets are included here.
- The current APK was generated on 2026-12-15 after the currently uncommitted mobile offline changes. It has not been installed on a device. ADB was unavailable because its daemon failed to start.
- Candidate version is `1.3` / code `4`, above the inspected APK's code `3`.

## Production verification status

- The web lookup tool could not access either production endpoint during this audit. Prior repository reports state that local DNS resolution was denied. Therefore current backend health/readiness, auth, S3, and database behavior are **not verified in this environment**.
- No production writes, signups, database migrations, S3 operations, service restarts, or deployments were performed.
- Existing reports describe past TypeScript, Jest, backend tests, and APK builds; they are historical evidence and do not replace current release testing.

## Release plan from this audit

Durable local media upload is still not implemented because the current API creates a new row on upload and has no tested idempotent attach-to-existing-memory contract. Offline AI, auth, SOS delivery, and live location remain internet-dependent. The candidate APK will only be described as verified for the specific automated checks and metadata that were actually run; device testing and EC2 deployment remain separate steps.
