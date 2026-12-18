# SmritiCare Complete Database Audit

**Audit date:** 2026-12-18
**Scope:** repository database architecture and production schema reconciliation for Supabase project `yzqxcbfglacrqaoyeoef`

> **Production update (2026-12-18):** The six pending migrations listed in the historical audit below have since been applied through Supabase MCP. Current verified status is in [SMRITICARE_DATABASE_REBUILD_REPORT.md](./SMRITICARE_DATABASE_REBUILD_REPORT.md). This file retains the original pre-migration findings for audit history; those findings are not the current production state.

## Executive summary

The application uses a custom Express authentication layer (bcrypt password hashes in `User`, JWT sessions) and Prisma/PostgreSQL, with private S3 object keys stored by the backend. Android maintains a separate SQLite/AsyncStorage offline store and synchronizes stable IDs through authenticated APIs. The checked-in PostgreSQL migration sequence contains the caregiver ecosystem and all three Medical Help tables; earlier reports stating that the MedicalDocument base migration was absent are stale.

Production currently records only the initial Prisma migration. Read-only catalog inspection confirmed that the caregiver ecosystem and Medical Help tables are not present there. The production initial migration checksum equals the committed initial SQL bytes; a Windows CRLF working-copy conversion had caused the apparent mismatch. `.gitattributes` now pins PostgreSQL migration SQL to LF.

No production SQL was executed. The connected Supabase MCP grants read-only access, and a direct PostgreSQL connectivity check from this environment failed with DNS `ENOTFOUND`. Therefore production migration authorization cannot be exercised from this session.

## Architecture and feature-to-database mapping

| Application feature | PostgreSQL models | Notes |
| --- | --- | --- |
| Accounts, profile, roles | `User`, `UserRole` | Backend auth uses `User.password` hash and JWT; no Supabase Auth user table was found in the application path. |
| Caregiver connection and invitations | `CaregiverPatient`, `CaregiverInvite`, `CaregiverConnectionRequest`, `ConnectionRequestStatus` | Active connection is distinct from a pending request. Pair uniqueness is enforced for `CaregiverPatient`. |
| Memories and media | `Memory`, `MemoryMediaDeletion` | Memory is patient-owned; creator/updater attribution is separate. Media cleanup outbox intentionally has no FK to Memory so it can survive owner-row deletion while S3 cleanup retries. S3 remains private and uses object keys. |
| Tasks and reminders | `Task` | Patient-owned scheduled tasks; local offline records synchronize by stable IDs. |
| Caregiver notes and audit | `CaregiverObservation`, `CaregiverObservationAuditEntry`, `ObservationStatus` | Audit entries preserve prior/new values; trigger prevents audit mutation. |
| Caregiver assessments and audit | `CaregiverAssessment`, `CognitiveAuditEntry` | Separate from game-generated scores; audit references use restrictive deletion. |
| Games and results | `Game`, `GameResult` | Results are immutable and owner-scoped; stable client IDs make retries idempotent. |
| Patient cognitive scores | `CognitiveScore` | Kept distinct from caregiver assessments; immutable record protection is applied by trigger. |
| GPS latest/history | `PatientLocation`, `PatientLocationHistory` | Latest location is one-to-one; historical points use stable IDs and patient/time indexes. Consent remains application-enforced. |
| Medical documents/access/appointments | `MedicalDocument`, `MedicalAccessGrant`, `DoctorAppointment` | Patient owns records; uploader is separately recorded; caregiver grants default-deny and are not implied by a connection. |
| Emergency contacts and alerts | `EmergencyContact`, `Alert`, `AlertStatus`, `AlertSourceType` | Alerts are patient/caregiver scoped and deduplicated by source tuple. |

Local mobile SQLite includes game results, cognitive scores, memories, tasks, user profile, alerts and a sync queue. Existing tests cover owner scoping, tombstones, retry behavior and immutable score retries. No schema change was made to the mobile database in this audit.

## Production catalog findings

Read-only inspection found the initial application tables (`User`, `CaregiverPatient`, `CaregiverInvite`, `EmergencyContact`, `Task`, `Memory`, `MemoryMediaDeletion`, `Game`, `GameResult`, `CognitiveScore`, `PatientLocation`, `Alert`) and `_prisma_migrations`. `CaregiverConnectionRequest`, caregiver observation/audit/assessment tables, `CognitiveAuditEntry`, `PatientLocationHistory`, and the three Medical Help tables were absent. Production `Memory` also lacked the actor/deletion columns introduced by the caregiver migration.

The only completed Prisma migration record is `20261202000100_initial_schema`, with zero reported migration steps. The production checksum matches the original committed migration when read as LF bytes. Supabase's own migration listing contains a separate entry and is not Prisma's `_prisma_migrations` ledger. A missing Prisma ledger entry alone was not used as proof of table absence; catalog inspection independently established absence for the listed new objects.

Catalog inspection found RLS enabled on existing application tables and no row policies, views, materialized views, application triggers or application functions in the exposed public schema. Existing tables are owned by `postgres`; application roles had no row DML grants. The API's database adapter uses `DATABASE_URL`; Prisma CLI uses `DIRECT_URL`. The current local environment now has both variables pointing to the same Supabase session-pooler endpoint; connection attempts from this execution environment fail at DNS before authentication.

The privilege query found `REFERENCES`, `TRIGGER`, and `TRUNCATE` grants to `anon`, `authenticated`, and `service_role`; it found no `SELECT`, `INSERT`, `UPDATE`, or `DELETE` grants. The Supabase catalog advisory flags `_prisma_migrations` because RLS is disabled. Migration 004 now enables RLS on that ledger and revokes all table privileges from the client roles. No row policies were found. SmritiCare uses its own JWT and text CUID user IDs rather than `auth.uid()`, so no Supabase Auth-based policies can safely be inferred; the intended architecture is backend-only database access, with no Data API policies.

## Problems and corrections made

1. **Migration line-ending ambiguity:** the production initial checksum matched the committed baseline, but a Windows CRLF checkout hashed differently. Added `.gitattributes` to keep PostgreSQL migration SQL LF and normalized the working file without changing its SQL content.
2. **Medical migration sequence:** the base `20261216000200_medical_documents` migration exists locally and precedes access, appointment and uploader migrations. Earlier reports claiming it was missing should be superseded.
3. **Missing uploader index in Prisma declaration:** added `@@index([uploaderId])` so the schema matches the uploader migration.
4. **Retention integrity:** changed historical patient-owned Memory, Task, caregiver observation/assessment, game result and cognitive score relations to `RESTRICT`; migration 004 replaces only the corresponding FK actions and does not update/delete rows. Mutable/ephemeral connection, alert and current-location relations retain their existing deletion semantics.
5. **Immutable patient score synchronization:** fixed game/cognitive score retry paths so a repeated stable ID cannot overwrite a stored result; added automated regression coverage.
6. **Data API access hardening:** migration 004 enables RLS for new tables, revokes inherited table grants from Supabase client roles, and sets default privileges for the Prisma owner. No client-facing policies are added; the Express backend remains the authorized data path.
7. **Redundant indexes:** removed duplicate ordinary indexes for `CaregiverInvite.code` and `PatientLocation.patientId`, whose unique indexes already serve those lookups. Migration 004 drops only those redundant indexes while retaining uniqueness.

## Remaining risks

- Production migration sequence remains unapplied and production schema is not aligned with the repository.
- Runtime `DATABASE_URL` and migration `DIRECT_URL` are not the same target in the local configuration. Do not deploy until the intended runtime target is verified without revealing credentials.
- The database contains no RLS policies; current access depends on backend-only database credentials and API authorization. If direct Supabase Data API access is later introduced, policies must be designed and tested before enabling it.
- RESTRICT actions intentionally prevent deleting accounts/catalog rows that still own retained history. Account erasure requires an explicit, audited retention/export policy rather than cascading deletion.
