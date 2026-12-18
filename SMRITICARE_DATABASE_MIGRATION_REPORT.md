# SmritiCare Database Migration Report

**Production state:** Six pending migrations applied and verified on 2026-12-18 through Supabase MCP.
**Project:** `yzqxcbfglacrqaoyeoef`.

## Ordered sequence

| Order | Migration | Production result |
|---|---|---|
| 1 | `20261202000100_initial_schema` | Pre-existing; checksum verified |
| 2 | `20261216000100_caregiver_ecosystem` | Applied |
| 3 | `20261216000200_medical_documents` | Applied |
| 4 | `20261217000100_medical_access_grants` | Applied |
| 5 | `20261217000200_doctor_appointments` | Applied |
| 6 | `20261217000300_medical_document_uploader` | Applied |
| 7 | `20261217000400_database_security_hardening` | Applied |

## Reconciliation and observed effects

The ordered SQL was applied via Supabase MCP migration operations. Post-application catalog checks found all 21 Prisma application tables, the four required Memory attribution/deletion columns, all three medical tables, medical indexes and uniqueness, and five medical foreign keys with `ON DELETE RESTRICT`. RLS and fail-closed policies cover the 21 application tables plus `_prisma_migrations`; four immutable audit/result triggers are installed.

The `_prisma_migrations` ledger now contains seven successful rows. The existing baseline row/checksum was preserved. The six later rows were added only after matching local SQL checksums and verifying the database effects. Their `applied_steps_count` is zero because the SQL was applied through MCP rather than Prisma Migrate. Supabase's separate migration history also records the six MCP operations.

The uploader migration was run after MedicalDocument creation. Its nullable-to-required backfill targets only rows whose `uploaderId` is null, assigning the owning patient; at the time it ran, the MedicalDocument table was newly created and empty. No existing patient records were deleted. No unrelated tables or protected Supabase Auth/Storage/AWS resources were targeted.

## Tool limitation and verification boundary

Prisma CLI could not connect directly to production because hostname resolution failed in this execution environment. Therefore `prisma migrate status` was not verified via Prisma's schema engine. Production DDL, catalog state, and both migration-history ledgers were instead confirmed with Supabase MCP SQL queries. No backend deployment, PM2 restart, or production API smoke test was performed.
