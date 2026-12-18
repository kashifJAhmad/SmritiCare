# SmritiCare Database Rebuild Report

**Date:** 2026-12-18
**Supabase project:** `yzqxcbfglacrqaoyeoef`
**Result:** Application schema migrations applied and verified through Supabase MCP.

## Changes applied

The project was verified as `ACTIVE_HEALTHY` (PostgreSQL 17.12, database `postgres`, schema `public`). Six pending migrations were applied in dependency order: caregiver ecosystem, medical documents, medical access grants, doctor appointments, medical-document uploader, and database security hardening. The existing initial schema was retained. The operation was additive and did not drop or recreate application tables or delete application rows.

All 21 expected application tables are present. The schema includes the six caregiver/GPS/audit additions and the three Medical Help tables. `Memory` contains `createdById`, `updatedById`, `createdByRole`, and `deletedAt`. Medical tables have the expected columns, indexes and foreign keys; all five medical foreign keys use `ON DELETE RESTRICT`. The uploader migration adds `uploaderId` and its index; it was applied after the base document table.

The hardening migration enabled RLS across the 21 application tables and `_prisma_migrations` (22 RLS tables), installed 22 fail-closed policies, and removed client-role table grants. Four immutable audit/result triggers are present. Supabase Auth, Storage schemas/buckets/files, extensions, unrelated objects and AWS S3 were not targeted. No patient or application records were deleted.

## Migration records

All seven Prisma migrations, including the existing initial baseline, are now recorded as completed with checksums matching the local migration SQL. The six newly applied entries use `applied_steps_count = 0`, consistent with resolving migrations already executed outside Prisma Migrate. Each entry was added only after its migration SQL had been applied and catalog effects verified. Supabase's own migration history separately contains the six MCP-applied migration records.

The direct database DNS route from this execution environment remained unavailable, so Prisma CLI migration status could not be run against production. Prisma validation and client generation work locally; production state was checked through Supabase MCP catalog queries. No production backend deployment or PM2 restart was performed.

## Local verification

- Prisma schema validation: passed.
- Prisma Client generation: passed (v7.10.1).
- Backend TypeScript build: passed.
- Full backend test suite: passed, including 73 migration-consistency assertions and 17 immutable-result assertions.
- `git diff --check`: passed; Git emitted only line-ending advisory warnings.

## Scope and remaining work

The database now matches the application schema migration sequence, but this task did not deploy backend code or verify production API behavior. Before using Medical Help in production, deploy the compatible backend separately, then run authenticated API smoke tests. Preserve the current migration files and ledger; do not replay the sequence.
