# SmritiCare Production Database Sync Report

> **Superseded status:** This report records the pre-migration inspection. Since it was written, the six pending migrations were applied and verified. See [the final rebuild report](./SMRITICARE_DATABASE_REBUILD_REPORT.md) and [production migration report](./SMRITICARE_PRODUCTION_MIGRATION_REPORT.md) for current state.

**Current review:** 2026-12-18
**Supabase project:** `yzqxcbfglacrqaoyeoef`
**Access:** read-only catalog inspection
**Production writes:** none

## Current result

Production remains unsynchronized with the checked-in Prisma schema. The initial Prisma migration is recorded as completed; the caregiver ecosystem and Medical Help tables are absent from the production catalog. No SQL was applied.

The connected Supabase MCP is configured read-only. A direct PostgreSQL connection test from this environment failed with DNS `ENOTFOUND`; Prisma migration status also returned a schema-engine error. This prevents production migration execution here. No backup plan was made a blocker; no production write was attempted.

## Verified catalog and history

- Project reference matched `yzqxcbfglacrqaoyeoef`; project status was `ACTIVE_HEALTHY`, region `ap-southeast-1`, PostgreSQL 17.12.
- Existing production tables include `User`, `CaregiverPatient`, `CaregiverInvite`, `EmergencyContact`, `Task`, `Memory`, `MemoryMediaDeletion`, `Game`, `GameResult`, `CognitiveScore`, `PatientLocation`, `Alert`, and `_prisma_migrations`.
- Absent: caregiver request/observation/audit/assessment/location-history structures and `MedicalDocument`, `MedicalAccessGrant`, `DoctorAppointment`.
- Production `Memory` lacked the actor and tombstone columns added by the caregiver migration.
- Prisma `_prisma_migrations` has one completed non-rolled-back record: `20261202000100_initial_schema`; stored checksum `fb1f6155da80209dbdc5772649c101064aafc3adea119514f86cc93ba0f5748a`.
- The committed baseline SQL has that same SHA-256 when represented as LF bytes. A previous local comparison used a CRLF working copy (`C5B14...`) and was misleading. `.gitattributes` now pins PostgreSQL migration SQL to LF; baseline SQL statements were not changed.
- Supabase's separate migration listing contains `20261202145049 initial_smriticare_postgresql_schema`; it is not the Prisma migration ledger and is not evidence that Prisma migrations ran.
- Catalog inspection found RLS on existing application tables, no row policies, and no public views, functions or triggers. The Express backend uses a custom bcrypt/JWT `User` authentication flow; its database adapter uses `DATABASE_URL`, while Prisma migration config prefers `DIRECT_URL`.

No patient rows, credentials, connection strings, or secret values were queried or included.

## Local PostgreSQL sequence

1. `20261202000100_initial_schema`
2. `20261216000100_caregiver_ecosystem`
3. `20261216000200_medical_documents`
4. `20261217000100_medical_access_grants`
5. `20261217000200_doctor_appointments`
6. `20261217000300_medical_document_uploader`
7. `20261217000400_database_security_hardening`

The MedicalDocument base migration exists; earlier reports saying it was missing are stale. Uploader migration follows the base table and backfills null uploader IDs from the owning patient. The hardening migration adjusts retention FKs and grants/RLS, without changing patient rows.

## Production readiness and next steps

The initial checksum is reconciled; no manual baseline insertion or `migrate resolve` was performed. The next controlled migration run requires an approved writable connection, a fresh catalog/migration-history check, verification of FK names and validated state, and an ordered normal Prisma deploy workflow. Stop if the live catalog differs. Do not edit applied history or use reset/db push. Verify schema and migration records read-only afterward, then deploy backend code separately.

The local runtime `DATABASE_URL` and migration `DIRECT_URL` resolve to different targets. Their values were not exposed or changed. Confirm intended production target alignment before deployment.

See [SMRITICARE_DATABASE_MIGRATION_REPORT.md](./SMRITICARE_DATABASE_MIGRATION_REPORT.md) for the prepared migration sequence and static review. No production database, AWS, Nginx, PM2, web application, patient data, or migration history was modified.
