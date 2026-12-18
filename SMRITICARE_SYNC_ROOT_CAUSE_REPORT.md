# SmritiCare Memory and Image Synchronization Root Cause Report

**Date:** 2026-12-17  
**Repository:** `D:\GitHub\SmritiCare`  
**Production changes:** None  
**Database migrations/deploys:** None  
**Commit/push:** None

## Summary

The code review found two confirmed Android synchronization defects, one confirmed media-link reliability gap, and one confirmed media retry/idempotency gap:

1. The patient Memory screen was mounted without `patient.id`. Its offline text-memory path therefore used the placeholder account ID `patient_local`, while the sync manager only processes queue entries for the authenticated patient's real ID. These text memories could remain on the device and never reach the server.
2. The Android SQLite merge always wrote server memories as active. A memory soft-deleted on another client could be reactivated in the local cache when pulled by sync.
3. Memory image URLs returned by the backend are private S3 pre-signed URLs that expire after 300 seconds. The web UI already fetches a fresh link after an image error; the Android memory UI previously had no such recovery and could leave a valid memory image appearing broken after link expiry.
4. Media upload retries had no stable client operation ID. If the backend committed the memory and S3 object but the response was lost, a retry could create another memory/object. Web and Android now reuse a stable `memoryId` for a form retry, and the backend verifies ownership and matching metadata before returning the original result.

Targeted local fixes were made for these defects. Media uploads now also use a stable client operation ID so a retry after a committed request does not create another Memory row or S3 object. Automated checks pass. **Actual Web↔Android database persistence and S3 transfer remain unverified** because no isolated staging environment/test accounts or usable Android device session were available. Production synchronization is not claimed fixed.

## 1. Android memory creation flow

### Text memory

1. `src/screens/memories/MemoryScreen.tsx` validates title and description.
2. The patient path creates a SQLite record with `createMemoryLocally` and a stable generated local memory ID.
3. It queues a `MEMORY/CREATE` operation containing the title, description, category, type and creation timestamp; text records have no media key.
4. `src/services/syncManager.ts` selects pending queue rows for the authenticated `currentUserId` and sends `POST /api/sync/push` with a Bearer token.
5. `backend/src/controllers/sync.controller.ts` takes the owner from the authenticated request, not the payload. `processSyncPush` inserts the memory using the stable memory ID and authenticated user ID.
6. On a server `SUCCESS` acknowledgement, the client marks the local row synced and removes the queue row. A failed request remains queued for retry.

**Confirmed defect:** `App.tsx` mounted the patient `MemoryScreen` without its `userId` prop. The screen fell back to `patient_local` for local storage/queue ownership. Since the sync manager is scoped to the real authenticated ID, it did not select that queue item. The fix passes `patient?.id`, uses the stored authenticated ID as a fallback, and refuses new local create/delete operations if the actual patient identity is unavailable. The legacy `patient_local` fallback remains read-only for loading old cache data.

### Photo and voice memory

1. The screen selects/captures a local file and constructs multipart FormData with `file`, `title`, `description`, `category`, `type`, and a stable `memoryId` retained for retries of the same form submission.
2. Patient upload calls `POST /api/memories/upload`; caregiver upload calls `POST /api/memories/upload/patient/:patientId`.
3. The Bearer token is attached. The browser-generated/native multipart boundary is left to FormData; the client does not set a multipart Content-Type manually.
4. Express mounts the upload router at `/api/memories/upload`; authentication middleware runs before its Multer/controller chain. The controller uses the authenticated actor as owner for patient uploads and validates caregiver relationship for patient-scoped uploads.
5. After actor/relationship authorization, the backend checks whether the requested Memory ID is already present. A matching owner/creator/type/metadata retry returns the existing row without another S3 write. Otherwise, it creates an owner-scoped S3 key, uploads the object, then creates the Prisma Memory row with `userId` set to the patient, attribution fields set to the actor, and `imageUrl` or `audioUrl` set to the S3 key. If persistence fails after upload, best-effort cleanup is attempted. Concurrent duplicate IDs are resolved using the existing unique Memory ID; the losing request cleans only its own generated object. The API returns the persisted memory and a signed media URL.
6. Android reloads memories from the API after a successful media upload.

**Offline limitation:** photo/voice uploads are direct server requests. They are not added to the SQLite pending media queue. An offline upload fails and is not a server-confirmed memory; the selected image/recording remains available to retry while the screen remains open. A durable offline media queue is not implemented.

## 2. Web memory creation flow

- Text: `web/src/pages/MemoriesPage.tsx` calls `api.createMemory` for the authenticated patient or `api.createPatientMemory` for a selected connected patient. These issue JSON `POST /api/memories` or `POST /api/memories/patient/:patientId` with title, description and category.
- Photo/audio: the page calls `api.uploadMemory` or `api.uploadPatientMemory`; the API client sends multipart FormData to the same upload paths as Android. It does not manually set the multipart boundary.
- The API client attaches the JWT Bearer header. Backend patient/caregiver routes derive the actor from authentication and enforce patient ownership/active caregiver access.
- The web page updates its local view only after it receives the successful server response. Its resource hook also reloads server data.

## 3. Contract comparison

| Operation | Android | Web | Backend behavior |
|---|---|---|---|
| Patient text create online | Local SQLite + `/api/sync/push` | `POST /api/memories` | Authenticated user owns the row |
| Patient text create offline | Local SQLite queue | Not available offline | Android syncs later if queued under authenticated ID |
| Caregiver text create | `POST /api/memories/patient/:patientId` | Same route | `userId` is selected patient; active relationship required |
| Patient media upload | `POST /api/memories/upload` | Same route | S3 object + Memory row in shared database |
| Caregiver media upload | `POST /api/memories/upload/patient/:patientId` | Same route | S3 object + patient-owned Memory row after relationship authorization |
| Patient list retrieval | `GET /api/memories` | Same route | Authenticated patient's active memories |
| Caregiver list retrieval | `GET /api/memories/patient/:patientId` | Same route | Active relationship and consent required |

Field names are compatible for the media route (`file`, `title`, `description`, `category`, `type`, `memoryId`). Text routes use `title`, `description`, and `category`. The material mismatch found was Android's local queue owner ID, not the HTTP route contract.

## 4. Retrieval, ownership, and cache behavior

- Backend patient lists query `userId` and `deletedAt: null`, sorted newest-first. Caregiver lists first validate active caregiver access, then use the same patient-owned query.
- The API currently returns the full list; no pagination or date filter is implemented.
- Web uses the selected patient ID for caregiver reads and the authenticated session for patient reads. `MemoryMedia` refreshes the record when a pre-signed URL fails.
- Android patient reads first show SQLite cache, then fetch the server list and upsert it. Caregiver memory reads are server-backed for the selected patient and are not mixed into the caregiver's personal cache.
- SQLite upsert checks an existing row's owner and preserves pending local operations. Previously, however, the active upsert reset `is_deleted` to zero even when the server record contained `deletedAt`. This could resurrect a deleted cached row. The local merge now applies a server tombstone to an existing synced row and does not overwrite pending local work or another account's row.
- `processSyncPull` returns memory rows updated since the last cursor, including soft-deleted rows. This supplies the tombstone needed for deletion synchronization.

## 5. Image storage and retrieval

- The storage service uses private S3 objects with owner-scoped keys under `memories/<patientId>/<uuid>.<extension>`.
- The database stores the stable object key, not a public S3 URL.
- API serialization signs `GetObject` reads for 300 seconds. The bucket remains private; no public access or IAM changes were made.
- Web retries by requesting a fresh record/list after image/audio loading errors.
- Android previously cached the returned signed URL and had no refresh handler. Android now refetches the authenticated memory record/list once after an image error, updates its cached URL, and presents a retry control if that refresh/image load still fails.
- Web and Android media submissions preserve one generated memory ID for a retry of the same form operation. The backend uses the existing unique Memory ID as an idempotency guard, verifies patient/creator/type and text metadata, and rejects a reused ID with different metadata. No database schema change was needed.
- This provides recovery when a signed URL expires while online. It does not make private S3 images available offline; the client does not download media into a durable offline file cache.
- No actual S3 upload, GET, or object existence check was performed in this task.

## 6. API/database identity

- Android production API configuration is `https://smriticare-api.duckdns.org`; Android debug configuration uses the existing emulator/local development address.
- Web production resolves `VITE_API_BASE_URL` and rejects non-HTTPS API origins; the deployed Vercel variable was not inspected in this task.
- The local `backend/.env` was parsed without outputting any connection string or password. Both `DATABASE_URL` and `DIRECT_URL` are valid PostgreSQL URLs whose host/user project reference matches the expected Supabase project ID already documented for SmritiCare. `backend/.env` is ignored and untracked.
- This proves only the local file's configured provider/project. It does **not** prove the running EC2 process uses that file or that production points at the same project. No production runtime inspection or database query was made.

## 7. Confirmed root causes and status

| Finding | Evidence | Status |
|---|---|---|
| Offline Android text memory used placeholder owner because App omitted patient ID | App mount and `MemoryScreen` fallback compared with sync queue filtering by authenticated ID | **Fixed locally** |
| Server soft-delete could be reactivated in Android SQLite | Pull includes `deletedAt`; upsert always wrote `is_deleted=0` | **Fixed locally; regression-tested** |
| Android did not refresh expired S3 signed image URLs | Backend 300-second signer and Android Image had no `onError`; web had refresh behavior | **Fixed locally with one refresh/retry path** |
| Media upload retry could create duplicate memory/object after response loss | Upload controller always generated a new row/object; clients had no stable request ID | **Fixed locally with existing Memory ID and automated retry/concurrency tests** |
| Android photo/audio uploads do not queue offline | Media upload is a direct authenticated request; no media queue operation exists | **Confirmed limitation; not changed** |
| Live production DB identity and actual records | Local config cannot establish running EC2 environment or production DB data | **Not verified** |
| Actual S3 transfer/access across clients | No isolated S3 staging bucket/account was configured | **Not tested** |

These code findings are credible causes for offline text-memory non-sync, stale deleted memories, and images appearing broken after link expiry. They do not prove every reported live discrepancy has only these causes. Production records and request logs would be needed for that conclusion.

## 8. Files changed

- `App.tsx` — pass authenticated patient ID into the patient Memory screen.
- `src/screens/memories/MemoryScreen.tsx` — use authenticated identity for offline local reads/writes and refresh expired image links with a visible failure/retry state.
- `src/database/repositories/memoryRepository.ts` — apply server tombstones without cross-account writes or overwriting pending local operations.
- `src/database/repositories/__tests__/memoryRepository.test.ts` — test tombstone application, owner isolation, and preservation of pending operations.
- `backend/src/controllers/memoryUpload.controller.ts` — stable media upload IDs and owner-checked idempotent retries, including concurrent unique-ID collisions.
- `backend/tests/memoryUpload.test.cjs` and `backend/package.json` — regression tests wired into the backend test command.
- `web/src/api/client.ts` and `web/src/pages/MemoriesPage.tsx` — stable web media upload IDs retained across retries.
- `SMRITICARE_SYNC_ROOT_CAUSE_REPORT.md` — this report.

All other uncommitted changes were preserved. No backend route, schema, production config, S3 object, or database record was changed.

## 9. Tests executed

| Check | Result |
|---|---|
| Mobile TypeScript `npx tsc --noEmit` | **PASS** |
| Mobile Jest | **PASS — 7 suites, 27 tests**, including 3 new memory cache/tombstone tests |
| Backend `npm test` | **PASS** — backend Prisma generation/build and configured storage, media idempotency, ownership, caregiver, cognitive, CORS, and staging-preflight suites |
| Web `npm run typecheck` | **PASS** |
| Web `npm run build` | **PASS** — Vite production output generated locally |
| `git diff --check` | **PASS** (line-ending conversion warnings only) |
| Cross-platform staging persistence | **NOT TESTED** — no staging database/accounts configured |
| Real S3 upload and retrieval | **NOT TESTED** — no isolated staging bucket/test account used |
| Physical-device memory/image test | **NOT TESTED** — ADB did not return a device list during the previous diagnostic check |
| Production API/database inspection | **NOT TESTED** — no production writes or authenticated tests made |

The above builds/tests validate local source behavior only. They are not proof of Web↔Android live synchronization or production storage operation.

## 10. Remaining blockers and staging requirements

No `backend/.env.staging` or configured staging service was present. A safe end-to-end test requires:

1. A separately hosted staging API and HTTPS origin.
2. A dedicated non-production PostgreSQL database with the reviewed additive schema applied there only.
3. Synthetic patient and caregiver accounts, including an authorized test connection.
4. A separate private staging S3 bucket and staging-only credentials/role.
5. A staging Android build configuration and staging web API setting that cannot resolve to production.
6. An Android device/emulator authorized through ADB and browser access to the staging web app.

Then test both directions: create text/photo memory on Android and retrieve on web; create text/photo memory on web and retrieve on Android; verify the patient ID, database row, private S3 object/key and fresh signed media retrieval; edit/delete; test duplicate retry, offline text queue, media failure/retry, and ownership rejection. Do not use production patients or real S3 objects.

## 11. Production deployment requirements

No production action was taken. Before any production code deployment, review and approve the changes, ensure production migration state is compatible with the current backend schema, verify the actual EC2 process environment and database target through authorized secret-safe diagnostics, and deploy through the normal controlled process. No migration is proposed by this change. Do not treat local `.env` identity or passing tests as production verification.

## 12. Final status

- Targeted source fixes: **Implemented locally**.
- Automated backend/mobile/web checks: **Passed**.
- Staging synchronization: **Blocked / not tested**.
- Real S3 transfer: **Not tested**.
- Physical Android behavior: **Not tested**.
- Production synchronization: **Not verified**.
- Production migration/deployment: **Not performed**.
- Commit/push: **Not performed**.
