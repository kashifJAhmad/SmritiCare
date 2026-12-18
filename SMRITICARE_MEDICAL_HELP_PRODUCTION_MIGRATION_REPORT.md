# SmritiCare Medical Help Production SQL Migration Review

> **Superseded status:** This SQL review predates the authorized production migration. The ordered schema migrations have since been applied through Supabase MCP; see [the final production migration report](./SMRITICARE_PRODUCTION_MIGRATION_REPORT.md). The standalone SQL artifact remains a review artifact and was not executed as a single script.

## Status

**Prepared for review only; not executed.** A subsequent Supabase integration check used read-only access to inspect production catalogs; no production data was modified and no existing migration file was changed. The script is [SMRITICARE_MEDICAL_HELP_PRODUCTION_MIGRATION.sql](./SMRITICARE_MEDICAL_HELP_PRODUCTION_MIGRATION.sql). See [SMRITICARE_PRODUCTION_DATABASE_SYNC_REPORT.md](./SMRITICARE_PRODUCTION_DATABASE_SYNC_REPORT.md) for the live findings and blockers.

## Sources reviewed

- Complete `backend/prisma/schema.prisma`, including `User`, `MedicalDocument`, `MedicalAccessGrant`, and `DoctorAppointment` relations.
- All six directories under `backend/prisma/migrations-postgresql` and their `migration.sql` files.
- `backend/prisma.config.ts`, which selects `prisma/migrations-postgresql` for PostgreSQL migrations.
- Existing preflight and deployment-readiness findings in the repository.

The local PostgreSQL migration order is:

1. `20261202000100_initial_schema`
2. `20261216000100_caregiver_ecosystem`
3. `20261216000200_medical_documents`
4. `20261217000100_medical_access_grants`
5. `20261217000200_doctor_appointments`
6. `20261217000300_medical_document_uploader`

The document uploader migration alters `MedicalDocument`, backfills null `uploaderId` values from `patientId`, makes that column required, and adds its index and FK. It therefore requires the base document table first. The prepared SQL creates a missing document table directly in its final schema; it does not replay or edit those migration files.

## Production migration-history conflict

The subsequent read-only check confirmed one completed Prisma record, `20261202000100_initial_schema`. Its recorded checksum does not match the local file checksum. It also confirmed that the structural effects of `20261216000100_caregiver_ecosystem` are absent, including its additional tables and Memory columns. The Supabase migration listing separately reports a different initial migration identifier. These histories and the baseline checksum must be reconciled before applying this SQL or running `prisma migrate deploy`.

If the earlier one-record history is still accurate, applying this standalone SQL would create medical objects without recording the corresponding Prisma migrations. A future `prisma migrate deploy` could then try to create the same tables or re-add `uploaderId`. Do not run this script or `migrate deploy` until an authorized read-only preflight reconciles every later migration's physical effects with `_prisma_migrations`. Do not manually insert migration records or use `migrate resolve` without confirming the exact SQL effects and an approved baseline plan.

## SQL operations, in order

1. **`BEGIN`** — groups the schema work in one transaction so a failure can be rolled back by PostgreSQL. The script itself has not been run.
2. **Preflight `DO` block** — read-only checks that `public."User"("id")` exists as a text, non-null primary key. For any existing medical table it compares modeled columns, types, nullability, and defaults. It stops on unexplained drift instead of trying to repair or overwrite existing metadata. It allows `MedicalDocument.uploaderId` to be missing or nullable for the known uploader migration case, but refuses the wrong type or a database default.
3. **`CREATE TABLE IF NOT EXISTS public."MedicalDocument"`** — creates the document table only if absent, using Prisma's final fields and types, including required `uploaderId`, `VARCHAR(512)` storage key, timestamp precision, and primary key. It does not recreate an existing table.
4. **Uploader `ALTER`/`UPDATE` sequence** — adds `uploaderId` only if absent, sets it to the same row's `patientId` only where it is null, then enforces `NOT NULL`. This is the only operation that updates existing rows; it leaves all other document metadata untouched. Rows are not deleted or replaced.
5. **`CREATE TABLE IF NOT EXISTS` for `MedicalAccessGrant`** — creates the five default-deny boolean permissions, timestamps, and primary key if the table is absent.
6. **`CREATE TABLE IF NOT EXISTS` for `DoctorAppointment`** — creates appointment fields, `UPCOMING` status default, timestamps, and primary key if absent.
7. **Primary-key `DO` block** — accepts the expected `<Model>_pkey` on `id`; adds it if absent; stops if an existing primary key conflicts. Duplicate/null IDs cause PostgreSQL to abort the transaction rather than discard records.
8. **Eight `CREATE [UNIQUE] INDEX IF NOT EXISTS` statements** — create Prisma's ordered indexes, including the patient/caregiver unique index. Duplicate grant pairs or a same-named conflicting index cause the subsequent checks or index creation to fail and roll back the transaction. Existing same-named definitions are explicitly checked; equivalent differently named indexes stop for review rather than creating duplicates.
9. **Foreign-key `DO` block** — ensures five relationships point to `public."User"("id")` with `ON DELETE RESTRICT ON UPDATE CASCADE`. It accepts an exact validated constraint, adds one that is absent, and stops on a conflicting or differently named relation. Existing user/patient/caregiver rows are not changed. Orphaned references make FK validation fail and roll back.
10. **Index verification `DO` block** — compares index table, ordered key columns, uniqueness, valid state, and ready state; it raises an exception on mismatch so the transaction does not silently accept a conflicting index.
11. **Final `SELECT` verification queries** — report table presence; expected versus actual column types/nullability/defaults; exact ordered index columns and uniqueness; FK local and referenced columns, table/schema, actions, and validation; extra columns (reported but never dropped); and current Prisma migration records. These queries return schema and migration metadata, not patient rows. The history query is read-only and does not insert or update `_prisma_migrations`.
12. **`COMMIT`** — completes the transaction only after the prior checks succeed. On any error, the operator must allow the transaction to roll back and stop for review.

The SQL intentionally does not drop columns/tables, alter `User` or caregiver relationship tables, change S3/AWS, or write `_prisma_migrations`. It does not silently repair a partial table missing fields other than the known `uploaderId` case; such drift requires a separately reviewed forward migration.

## Schema coverage

- **MedicalDocument:** all current Prisma scalar fields; patient and uploader FKs to `User`; patient indexes and uploader index.
- **MedicalAccessGrant:** all permission fields default false; patient/caregiver FKs to `User`; unique patient-caregiver pair; patient and caregiver lookup indexes.
- **DoctorAppointment:** all current scalar fields and `UPCOMING` default; patient FK to `User`; patient/date and patient/status/date indexes.
- All new medical FKs specify `ON DELETE RESTRICT ON UPDATE CASCADE`.

## Additional production safety questions

- A safe recent backup and tested restore procedure must be confirmed before any production write. Neither was verified here.
- The read-only production catalog check is now available in [SMRITICARE_PRODUCTION_DATABASE_SYNC_REPORT.md](./SMRITICARE_PRODUCTION_DATABASE_SYNC_REPORT.md). It confirms the three medical tables are absent, but also shows the caregiver migration is absent and the initial migration checksum differs. Do not execute this medical-only SQL until a complete migration-history reconciliation plan is reviewed.
- Prisma does not represent PostgreSQL row-level security in this schema. The original initial migration enables RLS on its tables, while the checked-in medical migrations do not enable RLS on these new tables. This script does not change RLS or policies. Before exposing these Supabase `public` tables, the database/security owner must confirm Data API grants, RLS policy posture, and that the backend's database role retains the intended access.
- If schema or migration state differs from the assumed baseline, do not execute the SQL. Prepare a migration-history reconciliation plan first; this standalone SQL is not permission to skip or mark migrations applied.

## Files created

- `SMRITICARE_MEDICAL_HELP_PRODUCTION_MIGRATION.sql`
- `SMRITICARE_MEDICAL_HELP_PRODUCTION_MIGRATION_REPORT.md`

No files under `web/` were changed. Existing uncommitted work and migration files were preserved.
