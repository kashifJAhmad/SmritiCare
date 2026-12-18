# SmritiCare Production Migration Report

**Project:** `yzqxcbfglacrqaoyeoef`
**Production database:** PostgreSQL 17.12, `postgres` / `public`
**Status:** Applied and catalog-verified through Supabase MCP on 2026-12-18.

## Migrations applied

The initial baseline `20261202000100_initial_schema` was already present and its checksum matched the local LF-normalized migration file. The following six migrations were applied in order:

1. `20261216000100_caregiver_ecosystem`
2. `20261216000200_medical_documents`
3. `20261217000100_medical_access_grants`
4. `20261217000200_doctor_appointments`
5. `20261217000300_medical_document_uploader`
6. `20261217000400_database_security_hardening`

Each was submitted through Supabase MCP's migration tool. All completed successfully. No table or column drops, truncations, or row deletions were executed. Existing application tables were retained.

## Production verification

- All 21 expected Prisma application tables are present.
- `Memory` has the four added creator/updater/role/tombstone columns.
- `MedicalDocument`, `MedicalAccessGrant`, and `DoctorAppointment` columns are present with expected types and nullability.
- Medical foreign keys reference `User` and use `ON DELETE RESTRICT`.
- Expected medical indexes and unique patient/caregiver grant constraint are present.
- RLS is enabled on 21 application tables and `_prisma_migrations`; 22 fail-closed policies exist and no unexpected permissive policy was found.
- Four immutable audit/result triggers are present.
- Prisma migration history contains seven successful rows, matching all seven local migration names and SHA-256 checksums. The six MCP-applied rows have zero Prisma execution steps, because their SQL was executed by MCP and then reconciled after catalog verification.
- Supabase's separate migration history contains the six MCP migration entries.

## Migration-history reconciliation

Prisma Migrate could not reach the production host from this environment because its DNS lookup failed. After applying the six SQL files through MCP, a guarded ledger reconciliation checked the initial baseline row and refused to proceed if a pending name had any conflicting checksum/status. It inserted only the six exact local migration names/checksums whose SQL effects had already been verified. This was not a fabricated applied status; it records independently executed and verified SQL. No baseline record was changed.

## Preserved systems and remaining deployment

Supabase Auth, Storage, unrelated schemas/objects, and AWS S3 were not modified. No application data was intentionally removed. No EC2/PM2 deployment or backend restart was performed. The database schema is deployed, but production API behavior still requires a separately authorized backend deployment and smoke test.
