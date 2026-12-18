# SmritiCare Bug Fix Report

**Updated:** 2026-12-17

## Implemented locally in this cycle

| Issue | Cause | Fix | Verification |
|---|---|---|---|
| Offline Android text memories could stay local | Patient Memory screen was mounted without the patient ID and used `patient_local`, while SyncManager selects queued work by authenticated ID | Pass `patient.id`; use stored auth ID fallback; do not enqueue create/delete under a placeholder | Mobile TypeScript and Jest pass |
| Deleted memories could reappear in Android cache | Pull includes server tombstones, but SQLite upsert always set `is_deleted = 0` | Mark existing synced row deleted when `deletedAt` is received; preserve pending operations and account isolation | 3 repository regression tests pass |
| Android image memory could show broken image after signed URL expiry | S3 links expire after 300 seconds and Android lacked a refresh path | Re-fetch authenticated memory/list once on image error, update local cache, expose retry state | TypeScript passes; physical image test not run |
| Retrying a media upload could create duplicate memory/object | Media upload had no stable operation ID | Client sends stable `memoryId`; backend validates owner, creator, type and metadata; concurrent unique-ID collision returns winning record and cleans only the losing object's generated key | 5 backend idempotency tests pass |

## Still incomplete

- Photo and voice uploads do not queue for offline upload; user must retry while online.
- The upload idempotency tests use mocked storage/database behaviors; no real S3/database operation was performed.
- Actual Web↔Android data persistence and physical-device behavior remain unverified.
- Existing legacy media links and object existence were not checked against production.

No database schema change, production write, deployment, AWS change, APK build, commit, or push was performed.
