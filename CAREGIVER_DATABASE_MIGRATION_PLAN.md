# Caregiver database migration plan

**Status:** User approved additive implementation on 2026-12-16. Production migration remains gated on review of final SQL and explicit deployment approval.

## Existing schema inspected

The current PostgreSQL Prisma schema contains `User`, `CaregiverPatient`, `CaregiverInvite`, `Memory`, `MemoryMediaDeletion`, `Task`, `GameResult`, `CognitiveScore`, `PatientLocation`, and supporting tables/enums.

- `CaregiverPatient` immediately links a caregiver and patient; unique `(caregiverId, patientId)` prevents duplicates. It has no request status or action history.
- `Memory.userId` owns a memory. It has no creator, updater, deletion status, or attribution history. Media references point to S3 object keys/managed URLs.
- `GameResult` records game-generated score and time. It has no update metadata. These rows must be treated as immutable by new caregiver APIs.
- `CognitiveScore` stores patient score dimensions and timestamp, but no origin or audit history. It should remain unchanged for game submissions; new caregiver entered assessment data belongs in separate tables.
- `PatientLocation` has a unique patient ID and stores only the latest latitude, longitude, accuracy, and timestamps. It cannot represent history.
- Patient consent is currently `User.caregiverAccess` and `User.gpsSharing`.
- Existing services require a live caregiver/patient relation and, for care details, patient caregiver consent.

## Proposed additive schema

### 1. Formal connection requests

Add `CaregiverConnectionRequest`:

- `id String @id @default(cuid())`
- `caregiverId String`, `patientId String`
- `status ConnectionRequestStatus @default(PENDING)` enum: `PENDING`, `ACCEPTED`, `REJECTED`, `CANCELLED`, `DISCONNECTED`
- `requestedAt DateTime @default(now())`, `updatedAt DateTime @updatedAt`
- `acceptedAt DateTime?`, `rejectedAt DateTime?`, `cancelledAt DateTime?`, `disconnectedAt DateTime?`
- `actionedById String?` (user who accepted/rejected/cancelled/disconnected)
- `caregiver` and `patient` foreign keys to `User`, `onDelete: Cascade`; `actionedBy` optional relation to `User`, `onDelete: SetNull`
- indexes on `(patientId,status,requestedAt)`, `(caregiverId,status,requestedAt)`
- partial unique index for one pending request per pair (PostgreSQL SQL migration), plus pair/status lookup index

Keep `CaregiverPatient` as the accepted active authorization relation for backward compatibility. On acceptance, create it transactionally. Rejection/cancellation records remain in the request table. On disconnection, remove the active relation and mark the latest accepted request disconnected. Existing `CaregiverPatient` rows are preserved and treated as accepted legacy links; no conversion is required for authorization. An optional backfill to create accepted request history is not necessary and must be separately reviewed.

### 2. Memory attribution and deletion state

Add nullable fields to `Memory`:

- `createdById String?`, `updatedById String?`
- `deletedAt DateTime?`
- optional `createdByRole UserRole?` snapshot for clear display/audit of actor role
- nullable User relations with `onDelete: SetNull`; index `(userId,createdAt)` remains and add `(userId,deletedAt,createdAt)`

Existing rows stay patient-owned (`userId`) and receive null attribution/deletion fields. New memory APIs always set `userId` to selected patient and `createdById` to authenticated actor; edits set `updatedById`. Soft delete sets `deletedAt` first. S3 cleanup then uses the existing durable `MemoryMediaDeletion` queue; physical media cleanup remains retryable. All reads filter `deletedAt: null`.

### 3. Private caregiver observations

Add `CaregiverObservation`:

- `id`, `patientId`, `caregiverId`, `text String @db.Text`, `category String?`, `status ObservationStatus @default(ACTIVE)`, `createdAt`, `updatedAt`, `deletedAt DateTime?`
- foreign keys to `User`; indexes `(patientId,createdAt)` and `(caregiverId,patientId,createdAt)`
- status enum `ACTIVE`, `ARCHIVED`; soft delete retained for history

Observations are private caregiver records by default and are only returned to their authoring caregiver; they are not exposed to patient endpoints. The current additive model stores status, `updatedAt`, and soft deletion, but does not retain before/after text for edits. If immutable observation-change history is required, that needs a separately reviewed additive audit model before production migration.

### 4. Cognitive assessments and immutable audit

Do not add caregiver write/update operations on `GameResult` or game-generated `CognitiveScore`.

Add `CaregiverAssessment`:

- `id`, `patientId`, `caregiverId`, `score Int?`, `category String`, `notes String? @db.Text`, `reason String`, `recordedAt DateTime @default(now())`, `updatedAt DateTime @updatedAt`, `deletedAt DateTime?`
- patient/caregiver foreign keys and indexes `(patientId,recordedAt)` and `(caregiverId,patientId,recordedAt)`

Add append-only `CognitiveAuditEntry`:

- `id`, `patientId`, `caregiverId`, `assessmentId String?`, `recordType String`, `previousValue Json?`, `newValue Json`, `reason String`, `createdAt DateTime @default(now())`
- foreign keys; patient/time and assessment indexes

Create writes one audit entry in the same transaction as the assessment. Corrections update only caregiver assessments and append an audit entry with before/after values and reason. Never update game rows. Patient-visible reads can expose assessment values according to product policy while audit mutation records remain read-only and server controlled.

### 5. GPS location history

Add append-only `PatientLocationHistory`:

- `id`, `patientId`, `latitude Float`, `longitude Float`, `accuracy Float?`, `source String?`, `sessionId String?`, `recordedAt DateTime`, `receivedAt DateTime @default(now())`
- patient FK with `onDelete: Cascade`
- index `(patientId,recordedAt)` and optional `(patientId,sessionId,recordedAt)`
- stable client-generated location ID is the primary key for idempotency

Keep `PatientLocation` as latest location for existing API compatibility. Each accepted history insert and latest-row upsert occur in one transaction, subject to patient role, `gpsSharing`, valid coordinates, and caregiver relationship/consent on reads. Date filters are bounded and paginated. History older than 30 days is deleted by a controlled daily cleanup command; the current `PatientLocation` row is not part of the cleanup.

## Authorization rules

- A connection request does not grant patient data access. Acceptance requires `caregiverAccess` to be enabled and creates `CaregiverPatient` transactionally.
- Every caregiver operation verifies caregiver role, active `CaregiverPatient`, patient role, and `caregiverAccess`; location additionally requires `gpsSharing`.
- The backend derives actor IDs from JWT and verifies every target patient. It never trusts client supplied creator IDs.
- On disconnect, active relation is removed transactionally; all care APIs deny subsequent requests. The client invalidates patient caches and pending queued writes are re-authorized by the server at synchronization time.
- Patient memory reads show attribution but patients do not modify caregiver audit data.
- Patient and caregiver assessment writes use separate permissions. Game scores are immutable.
- Caregiver observations are private and have no patient read route unless a separate explicit product decision introduces one.

## Backward compatibility and preserving data

All proposed changes are additive. Existing users, active connections, memories, S3 object references, tasks, game scores, cognitive scores, and latest-location rows remain in place. New nullable attribution fields support old memories. Existing immediate connections continue working as active links. No table is dropped or renamed. Existing API paths can continue serving clients while new patient-scoped routes are introduced and mobile/web clients are updated.

## Migration and rollout sequence

1. Implement the additive Prisma schema and SQL only; compare it against Prisma's read-only datamodel diff.
2. Apply only to an isolated non-production Supabase project and run migration and API tests.
3. Deploy compatible backend code after the migration is present.
4. Present final SQL and a deployment report for explicit production approval before applying it to production.
5. Release web and Android clients using the new endpoints. Existing `CaregiverPatient` links remain active.
6. Verify with authorized test accounts; do not fabricate patient records.

The additive migration SQL has been generated and inspected locally. No migration has been applied to non-production or production; production remains blocked pending explicit approval of the final SQL and deployment report.

## Rollback

Preferred rollback is application rollback while retaining the additive database objects. Old code ignores new columns/tables. Do not drop the new schema during an application rollback. If a later cleanup is needed, first prove no deployed code or data depends on it, export affected records, and obtain separate approval for a destructive migration. No data-copy migration is needed for existing records under the proposed nullable/additive design.

## Risks and decisions needed

- Current Android writes target a five-minute interval only while the app is in the foreground. A native background service, restart recovery, and real-device QA remain unimplemented; the target is not a guarantee.
- GPS history is retained for 30 days; reads are bounded to a 30-day window and paginated.
- Request acceptance semantics: recommended acceptance creates the active relation even if `caregiverAccess` remains off; consent continues to gate detailed records.
- Observation privacy is private to the authoring caregiver. Assessment values may be visible to the patient; audit history is restricted to authorized caregivers.
- Existing `CognitiveScore` rows lack an origin field. They remain untouched and are treated as existing patient score records; all new caregiver assessments are stored separately.
- Media files remain private S3 objects. New caregiver upload route must use the existing authenticated S3 service and the selected patient's owner key path, with cleanup queue handling on database failure/deletion.
