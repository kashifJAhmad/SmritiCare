# SmritiCare Production Migration Review — Approval Gate

**Status: NOT APPLIED. Production approval is still required before any migration.**

## Proposed migration

File: `backend/prisma/migrations-postgresql/20261216000100_caregiver_ecosystem/migration.sql`  
Schema source: `backend/prisma/schema.prisma`  
Migration CLI configuration: `backend/prisma.config.ts` (`prisma/migrations-postgresql`).

The SQL was inspected locally. It is additive: creates request/observation status enums; adds nullable creator/updater/deletion metadata and indexes to `Memory`; creates caregiver connection request, observation and observation audit, assessment, cognitive audit, and patient location history tables with indexes/foreign keys; adds append-only audit triggers. A scan found no `DROP`, `TRUNCATE`, `DELETE FROM`, or table/column drop statements. Existing patient/game/memory/task/reminder/latest-location data and S3 objects are not intentionally rewritten by this SQL.

## Preconditions before production approval

1. Restore AWS/DNS/HTTPS access and verify the EC2 instance and active application process.
2. From the secure production runtime, inspect only the parsed database project/host and confirm it is the intended Supabase project; never print the URL.
3. Run a read-only Prisma migration status against the verified production target and inspect `_prisma_migrations`; do not infer status from local configuration.
4. Verify compatibility of the current production schema with the migration and review the full SQL in the linked migration file.
5. Establish a restore-capable Supabase backup or secure `pg_dump` procedure and confirm how a restore would be performed into an isolated database.
6. Apply to isolated staging first, then run staging backend/web/Android E2E tests.
7. Prepare a maintenance/cutover window, process restart plan, readiness checks, and monitoring.

These prerequisites are currently blocked by absent staging configuration and unreachable AWS/DNS/API endpoints. No production target was queried.

## Data preservation, rollback, and risks

- Migration is additive and has no backfill; existing rows keep nullable attribution fields. Existing `CaregiverPatient` links remain as they are.
- New relation tables require deployed code to use them; old application code should ignore the added objects, supporting an application rollback that leaves the additive schema in place.
- Do not automatically drop new tables or triggers as rollback. If a migration partially fails, stop, inspect migration state and database objects, and restore/remediate only under a separately approved recovery plan.
- Verify that migration ownership/permissions allow functions/triggers and that PostgreSQL enum/table/index names are absent or compatible before applying.
- Ensure the 30-day location cleanup job is scheduled only after the schema is present and tested. It must target only expired `PatientLocationHistory`, never latest `PatientLocation`, memories, or reminders.
- Prisma baseline and production migration history are unknown. Do not run `migrate deploy`, `migrate resolve`, `db push`, or reset against production until these checks and explicit approval are complete.

## Approval boundary

This document is a review plan only. The explicit production migration/deployment approval required by the project workflow has not been requested here after verification prerequisites; no schema-changing command was run.
