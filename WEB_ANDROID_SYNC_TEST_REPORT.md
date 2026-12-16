# Web–Android synchronization test report

> The follow-up status section later in this report is the current result and supersedes earlier gap/status statements.

**Date:** 2026-12-16

## Shared contracts inspected

Both clients continue using the existing Express backend and JWT authentication. New patient-scoped memory, caregiver assessment/observation, connection-request, and GPS history operations share the same API/database models. Web and Android source contracts target the same routes. No Supabase direct access was added to either client.

## Local verification

| Scenario | Result | Evidence / limitation |
|---|---|---|
| Caregiver request creates pending state only | PASS | Backend service test; no active link is created by request creation |
| Patient accepts only with caregiver access enabled | PASS | Backend test verifies disabled consent rejects acceptance and creates no link |
| Patient-scoped caregiver memory requires active relationship | PASS | Backend service test rejects writes without a live relationship |
| Assessment creation and audit are transactional | PASS | Backend test verifies both writes in one transaction |
| Web TypeScript and production build | PASS | `npm run typecheck && npm run build` |
| Android TypeScript and Jest | PASS | `npx tsc --noEmit`; 1 Jest suite / 2 tests |
| Actual web-to-phone / phone-to-web persistence | NOT TESTED | No connected non-production database/test account or device session was used |
| Media upload and S3 retrieval | NOT TESTED | No production or staging upload was performed |
| Disconnection against a second live client | NOT TESTED | Requires authorized connected test accounts and backend deployment |

## Synchronization behavior and limitations

Writes are server-confirmed before UI success in the new web/native flows. The Android location queue retries transient server/network failures, uses stable record IDs, and discards permanent authorization/validation failures. Formal caregiver request acceptance creates the active relation transactionally. Existing connections are preserved by using `CaregiverPatient` as the active authorization record.

No realtime transport is configured. Existing refresh-on-focus / foreground refresh is retained. Immediate refresh across a different already-open device is not proven; screens may need to regain focus or refresh on their existing cadence. Caregiver Android outgoing request cancellation is still missing. New caregiver memory operations do not work offline; they require server connectivity. Android location history is now available per selected day, with map links.

## Production status

No production database migration, backend deployment, Vercel deployment, user-data change, or physical-device test was performed. Cross-platform synchronization should be validated with authorized test accounts after staging migration and backend deployment.


## Follow-up status — 2026-12-16

| Operation | Local implementation | Automated test | Staging persisted Web↔Android test |
|---|---|---|---|
| Cancel outgoing caregiver request | Android UI calls shared API; server checks owner and pending status | Backend service test added; final result below | NOT TESTED |
| Observation audit | Transactional create/update/soft-delete history; author-only read route; immutable SQL trigger; web/native history view | Backend tests added; final result below | NOT TESTED |
| Native background GPS | Foreground service, consent/permission checks, idempotent queue/retry, conditional boot/app-update restoration | No Android instrumentation test available | NOT TESTED |
| Requests, memories, reminders, cognitive records, GPS history, disconnect in both directions | Shared API paths remain in place | Existing local API/service tests only; no two-client persistence assertion | NOT TESTED |

No staging configuration or test account/database is present in the workspace, and no production write was made. Device enumeration (`adb devices -l`) did not complete during the check. The Android-native lifecycle, GPS timing, actual backend persistence, cross-device refresh and disconnection revocation therefore remain unverified.

A staging run must apply the local additive migration to a separate staging database first, then use staging-only patient/caregiver accounts and verify persisted records from both client workflows. Do not use production patient data for this test.


### Test-environment note

An initial backend test run had an incomplete mock for one audit-read authorization assertion and attempted a read-only connection using the local test process configuration. The database connection failed before a query result was returned; no records were changed. The fixture was corrected, and the final passing suite exercises that path without a database connection. No staging database or production migration was used.
