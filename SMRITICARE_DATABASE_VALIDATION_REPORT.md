# SmritiCare Database Validation Report

**Date:** 2026-12-18

## Local checks

- `npx prisma validate --config prisma.config.ts`: passed; schema is valid.
- `npx prisma generate --config prisma.config.ts`: passed; Prisma Client v7.10.1 generated.
- `npm run build`: passed (Prisma generation and TypeScript compilation).
- `npm test`: passed. The full backend script completed all included test programs; migration consistency passed 73 assertions and immutable-result tests passed 17 assertions. Medical access, uploads, appointments, synchronization, storage and security suites passed.
- `git diff --check`: passed. Git printed line-ending advisory warnings only.

## Production checks through Supabase MCP

Project `yzqxcbfglacrqaoyeoef` was active and healthy. Database identity was `postgres`, schema `public`, PostgreSQL 17.12. All 21 expected application tables are present. MedicalDocument, MedicalAccessGrant and DoctorAppointment columns, indexes, uniqueness and five restrictive User foreign keys were verified. RLS is enabled on 22 tables (21 application tables and `_prisma_migrations`); 22 fail-closed policies exist, with no other public policies. Four immutable triggers are present. The seven-row Prisma ledger matches the local migration names/checksums; Supabase migration history separately records the six MCP migrations.

## Verification limits

Direct Prisma connection to production remains unavailable in this execution environment due DNS resolution failure, so `prisma migrate status` and live Prisma client queries were not run against production. The production schema and migration ledgers were inspected through MCP SQL. No production API/backend deployment, PM2 restart, AWS operation, physical-device test, or S3 data transfer was performed.

No tables or patient records were deleted in this migration work. Supabase Auth, Storage, unrelated schemas and AWS S3 were not modified. Production schema is deployed; coordinating backend code deployment and authenticated API smoke testing remains separate work.
