# SmritiCare caregiver system audit

> **Implementation status update — 2026-12-16:** The initial findings below describe the pre-change audit. The sections marked “Current implementation” supersede those earlier gap statements.

**Inspection date:** 2026-12-16
**Scope:** Existing web app, React Native Android app, Express API, Prisma schema, offline cache, and caregiver flows.
**Production data:** Not changed. No credentials or patient records were used.

## Connection synchronization

| Area | Finding | Status |
|---|---|---|
| Shared identity and database | Both clients use the same Express JWT identity. The API uses Prisma and the shared PostgreSQL `User` and `CaregiverPatient` tables. | Implemented |
| Caregiver connects to patient | Web and Android both send `POST /api/caregiver-connections/connect-patient` with `{ patientCode }`. The backend validates the caregiver role and patient code, then creates the unique caregiver/patient relation. | Contract matches |
| Patient connects to caregiver | The existing alternative route is `POST /api/caregiver-connections/connect` with `{ code }`; it consumes a caregiver invite and creates the same relation. | Implemented, legacy flow |
| Read connections | Both clients use `GET /api/caregiver-connections/patients` or `/caregiver`. | Contract matches |
| Cross-device refresh | Web resources load on mount; Android caregiver screens load on mount or explicit pull-to-refresh. There is no realtime subscription or periodic revalidation. An already-open screen can remain stale after a change on the other device. The web connect handler also starts, but does not await, its follow-up reload. | **Root cause of apparent sync delay** |
| Detailed patient-data access | A relationship alone does not grant care-data access. Patient `caregiverAccess` defaults to `false`; backend memory, task, game, alert, and location services enforce this separate patient consent. | Deliberate authorization gate; can look like a failed connection until enabled |
| Disconnect authorization | Deleting a relation revokes server access immediately because protected reads check the live relation. However, the Android generic GET cache is not invalidated after disconnection and can retain a prior offline copy. A device that is offline cannot learn of a remote revocation until it reconnects. | Needs cache invalidation / limitation |

## Existing caregiver features

| Feature | Current implementation | Gap |
|---|---|---|
| Patient connections | Connect, list, and disconnect endpoints and web/native UI exist. | No pending request state, accept/reject state, or explicit reconnection state in `CaregiverPatient`; creation is immediate after code entry. |
| Reminders | Backend has patient-scoped list/create/update/complete/delete routes. Web supports patient list/create/complete/delete; Android caregiver task editor supports create/edit. | Web edit UI is absent. Patient Android notification scheduling and cross-device refresh need verification. |
| Memories | Backend caregiver route can list a patient’s memories after consent. Existing generic create/upload/edit/delete routes act on the authenticated user’s own `userId`. Web caregiver view is read-only. | Patient-scoped caregiver memory create/edit/delete and S3 upload are not implemented. Simply enabling current controls would create data under the wrong account. No `createdBy` audit field exists. |
| Cognitive progress | Caregiver API can read game results and cognitive scores with relationship and consent checks. Patient game records are stored under the patient account. | `CognitiveProgressScreen` displays hard-coded sample categories/scores; it is not connected to the real patient API. No caregiver observation or assessment persistence/audit model exists. |
| Caregiver notes | `CaregiverNotesScreen` contains hard-coded example people, notes, dates, and external image URLs. “Add observation” is a placeholder. | Must be replaced with real empty/loading/error states; persisted observations require schema/API work. |
| GPS | Patient location update uses authenticated `PUT /api/location`; caregiver reads `GET /api/location/patient/:patientId`. Location is consent-gated and authorization-checked. | `PatientLocation` has one row per patient and is upserted; there is no history or route. No five-minute background tracking guarantee is implemented. Location history requires a new model/migration and device background-location work. |
| Caregiver game navigation | Patient app games are real and should remain. Caregiver Notes, Cognitive Progress, and the older caregiver screen include a “Games” bottom-nav item. | Remove game navigation from caregiver screens only. |
| Offline access | React Native caches authenticated successful GET responses per account and queues selected patient-owned writes. | Cached patient care data can survive a connection removal; cache is not encrypted. A remote revocation cannot be delivered to an offline device until reconnection. |

## API contract evidence

- Connection routes are mounted at `/api/caregiver-connections` and require JWT authentication.
- Web `api.connectPatient()` and Android connection forms both send `patientCode` to the same route.
- Patient-specific task routes exist at `/api/tasks/patient/:patientId` and support GET, POST, PUT, PATCH complete, and DELETE with backend relationship/consent checks.
- Patient memories currently have a caregiver read endpoint at `/api/memories/patient/:patientId`; no equivalent patient-scoped write/upload endpoint exists.
- Caregiver cognitive reads exist at `/api/games/patient/:patientId/results` and `/cognitive-scores`; no caregiver observation/assessment routes exist.
- Caregiver location reads are limited to the latest location returned by `/api/location/patient/:patientId`.
- No realtime transport is configured in the inspected Express app.

## Database changes requiring approval

The requested complete feature set cannot be implemented safely with the current schema. Before any migration, review and approve a proposal for:

1. Connection request status and lifecycle fields (pending/accepted/rejected, actor, timestamps), if requests rather than immediate code-based linking are required.
2. Patient-memory attribution (`createdBy`, `updatedBy`) and caregiver write authorization/audit metadata.
3. Caregiver observations and manual assessment records with actor, timestamp, reason, and immutable change history.
4. Append-only location history records (accuracy, timestamp, source) alongside the existing latest-location row.

No Prisma schema or production database changes have been made. No migration, `db push`, or production write was run.

## Safe implementation direction

- Add foreground/visibility revalidation and bounded polling for shared connection and patient-data reads.
- Await and surface web mutation reload failures.
- Invalidate the acting caregiver's cached patient API responses after a successful disconnect; explain offline revocation limits.
- Keep caregiver access gated by the patient's explicit consent.
- Route every patient-specific mutation through a patient-ID route that validates the live relationship and consent on the server.
- Replace sample caregiver data with real backend reads and honest empty states.
- Keep patient games intact while removing caregiver game navigation.
- Stage any schema-dependent work until its migration proposal is approved.

## Test limits

This was a source/configuration audit. No production account credentials were available, so live caregiver pairing, patient writes, media upload, location capture, and cross-device behavior have not been exercised against production. Tests must use authorized test accounts and avoid modifying real patient records.

## Current implementation

- Added an additive PostgreSQL migration for formal connection requests, memory attribution and soft deletion, private caregiver observations, caregiver assessments with append-only cognitive audit entries, and location history. `prisma validate`, backend build, and backend tests pass locally. The migration has **not** been applied to any database.
- Caregiver-created text/photo/voice memories now use the selected patient's identity and existing private S3 upload flow. Web and Android use patient-scoped authenticated endpoints. Patient gallery reads preserve caregiver attribution. Caregiver observation records are private to their author.
- Assessment entries are separate from game scores; each create/correction writes a cognitive audit row transactionally. The database migration protects audit rows from ordinary UPDATE/DELETE statements.
- Caregiver request accept/reject/cancel is supported by the backend and web; Android patient profile supports accepting/rejecting incoming requests. Accept requires `caregiverAccess`; a pending request does not create a link. Existing `CaregiverPatient` links remain usable.
- Web and caregiver Android have date-filtered location history from the shared API, with map links. Android patient location history queues records offline and retries transient failures, with server consent checks.
- Android GPS collection targets five-minute intervals only while foregrounded. Native Android background location service, restart recovery, and physical-device testing remain outstanding.
- A daily cleanup command and cron example delete only location-history rows older than 30 days. No production scheduler is installed.
- There is no configured non-production Supabase database, so migration execution, database persistence, S3 uploads, and cross-platform live-account synchronization are not verified. Production remains unchanged pending the separate approval gate.


## Follow-up status — 2026-12-16

This section supersedes earlier gap statements above.

- Android caregiver dashboard now loads outgoing caregiver connection requests and offers cancellation only for pending requests. The action uses the authenticated shared API and changes the displayed state only after the server confirms `CANCELLED`. Backend authorization checks caregiver ownership and `PENDING` status.
- Android patient GPS collection now uses a native Android location foreground service rather than depending only on JavaScript timers. It targets a capture about every five minutes, uses an ongoing notification, checks foreground/background location and notification permissions, keeps an account-bound pending upload queue, and uploads idempotent client IDs to the shared endpoint. A boot/package-replacement receiver attempts restoration only when stored consent is enabled and Android permissions remain granted. Android may defer or stop background work; a force-stopped app and manufacturer battery policies can prevent recovery.
- Caregiver observation create/update/soft-delete now append before/after records in the same database transaction. An authenticated audit-read route exposes only the authoring caregiver’s entries. PostgreSQL migration SQL installs a trigger that rejects update/delete of audit entries. Web and Android caregiver views can show history.
- The new audit table and trigger exist only in the local migration; no staging or production migration was run.
- Automated verification: web typecheck/build PASS; mobile TypeScript and Jest PASS; backend build/tests and Android Kotlin compile PASS.
- Staging end-to-end, persisted cross-client sync, production behavior, and physical-device behavior remain NOT TESTED. The workspace contains no staging database/API configuration; no staging credentials or accounts were used. `adb devices -l` did not return within the diagnostic window, so a connected device was not established.
