# SmritiCare Medical Backend Deployment Readiness

**Prepared:** 2026-12-18
**Status update (2026-12-18):** The production database migrations have since been applied and verified; this report's original pre-migration checklist is historical. Backend deployment remains blocked by missing AWS/SSH access in the execution environment. See [the backend production deployment report](./SMRITICARE_BACKEND_PRODUCTION_DEPLOYMENT_REPORT.md).

## 1. Root cause and scope

The mobile app now calls the Medical Help API, but the medical backend routes are not deployed to production according to the supplied deployment status. Local Express source mounts the authenticated medical router at `/api/medical`; until the production process runs a build containing that route registration and controllers, the client can receive 404 for document list/upload, appointment, or medical access requests.

This report prepares the local backend and database migration review. It does not independently verify the production process, database schema, active Nginx configuration, IAM role, or S3 bucket.

## 2. Backend components reviewed

- `backend/src/services/medicalAccess.service.ts`: patient self-access; connected caregiver check; active `MedicalAccessGrant` and per-action permissions; grant reactivation; revoke clears permissions.
- `backend/src/services/medicalDocument.service.ts`: 20 MiB cap; PDF/JPEG/PNG MIME validation; checks authorization before storage; stores patient owner and uploader separately; soft deletion; checks authorization before signed URL generation.
- `backend/src/services/doctorAppointment.service.ts`: patient ownership; `canManageAppointments`; appointment validation; soft archive.
- `backend/src/controllers/medicalAccess.controller.ts`, `medicalDocument.controller.ts`, `doctorAppointment.controller.ts`: authenticated actor derivation and response envelopes.
- `backend/src/routes/medical.routes.ts`: router authentication, upload parser, document, appointment and consent routes.
- `backend/src/app.ts`: mounts `/api/medical`.
- `backend/src/middleware/auth.middleware.ts`: bearer JWT validation and user identity.
- `backend/src/services/storage.service.ts`: AWS SDK default credential provider chain, patient-scoped medical object keys, private S3 Put/Get operations and short-lived signed downloads.
- `backend/src/server.ts`, `backend/src/config/database.ts`, `backend/prisma.config.ts`: dotenv startup, runtime PostgreSQL URL and Prisma migration URL loading.

The medical archive endpoint performs soft deletion and does not delete the S3 object. The document upload path uses Multer memory storage, with one file and a 20 MiB file limit. Validate resource use with staging-scale upload tests before production.

### Required route set

`GET/POST /api/medical/documents`, `POST /api/medical/documents/upload`, `GET/PUT/DELETE /api/medical/documents/:id`, `GET /api/medical/documents/:id/download`; `GET/POST /api/medical/appointments`, `GET/PUT/DELETE /api/medical/appointments/:id`; `GET /api/medical/access`, `GET /api/medical/patients/:patientId/access`, and `POST/PUT/DELETE /api/medical/access/:caregiverId`.

Routes require a valid JWT. Caregiver access also requires the active patient-caregiver connection and the specific active medical grant permission. Existing caregivers receive no default medical grant.

## 3. Database schema and migration package

The Prisma schema defines `MedicalDocument`, `MedicalAccessGrant`, and `DoctorAppointment`. The PostgreSQL migration history previously contained grant, appointment, and uploader migrations, but no checked-in migration creating the base `MedicalDocument` table. This report adds the missing base migration for review:

- **Added:** `backend/prisma/migrations-postgresql/20261216000200_medical_documents/migration.sql`
- **Order in the checked-in history:** after `20261216000100_caregiver_ecosystem`, before medical access, appointments, and the uploader alteration.
- **Contents:** additive `CREATE TABLE`, two patient retrieval indexes, and a patient foreign key to `User` with `ON DELETE RESTRICT`. SQL is transaction-wrapped (`BEGIN`/`COMMIT`). It creates metadata only; S3 bytes are not stored in PostgreSQL.
- **Model safety adjustment:** `MedicalDocument.patient` now uses `onDelete: Restrict` to prevent accidental cascading deletion of medical records when a patient account is deleted.

Expected fresh-history order:

1. `20261202000100_initial_schema`
2. `20261216000100_caregiver_ecosystem`
3. `20261216000200_medical_documents` **(new) **
4. `20261217000100_medical_access_grants`
5. `20261217000200_doctor_appointments`
6. `20261217000300_medical_document_uploader` (backfills prior document rows' uploader to the owning patient before enforcing NOT NULL)

The grant and appointment migrations create their tables and indexes with restrictive foreign keys. The uploader migration assumes `MedicalDocument` already exists.

### Production migration blocker

The live `_prisma_migrations` rows and PostgreSQL catalog were not queried. Since the new base migration is chronologically earlier than existing medical migrations, **do not run `prisma migrate deploy` until an authorized, read-only preflight confirms both migration history and table state**. If later medical migrations were already applied, `MedicalDocument` may exist from an out-of-band operation; the new `CREATE TABLE` would then conflict. If uploader was applied, the uploader column may already exist. In that case, reconcile the live schema and migration history with a reviewed baseline/resolve plan; do not blindly run the new file or edit an already-applied migration. If the table is absent and the earlier medical migrations are also pending, apply the reviewed sequence in isolated staging first.

Never use `db push`, database reset, table drop, or migration rollback that deletes data. The migration consistency test checks the SQL statically; it does not substitute for production schema introspection.

## 4. Environment and infrastructure dependencies

Confirm these on the production host through the approved secret-management path. Do not print values into logs or reports.

| Variable/config | Use | Readiness requirement |
| --- | --- | --- |
| `DATABASE_URL` | Runtime Prisma/PostgreSQL connection | Must point to the intended production PostgreSQL database; runtime config requires it. |
| `DIRECT_URL` | Prisma migration CLI (falls back to `DATABASE_URL`) | Use the intended direct/session connection approved for migration operations. |
| `JWT_SECRET` | JWT issue/verify | Preserve existing secret so current sessions remain compatible. |
| `S3_BUCKET_NAME` | Required at storage module initialization | Must be the existing private production bucket; do not substitute or create one as part of this package. |
| `AWS_REGION` | AWS SDK client region (default is `ap-south-1`) | Confirm actual bucket region and set explicitly. |
| AWS credentials | S3 calls | Existing EC2 instance role/default credential chain; no static keys in `.env` or code. |
| `PORT`, `HOST` | Express listener | Confirm current PM2/service and Nginx upstream agree. Do not change host during this deployment without a separate reviewed network plan. |
| `CORS_ORIGINS` | Exact browser-origin allowlist | Preserve current entries; native Android requests do not need a browser origin. Never use `*`. |

The backend `server.ts` and Prisma config load dotenv from the process working directory. Ensure PM2's configured `cwd` is the intended backend directory or inject the existing environment through the current process manager. Do not replace the environment file.

For medical S3 actions, the role needs `s3:PutObject` and `s3:GetObject` scoped to the medical object prefix. The wider existing application also uses object deletion for other media features, so preserve current required permissions; this package does not change IAM. Medical archive does not require object deletion. The medical API does not list the bucket or require `s3:GetBucketLocation`.

The checked-in Nginx template has `client_max_body_size 30m`, forwards Authorization, and proxies to `127.0.0.1:5000`; the local medical parser caps a file at 20 MiB. The template is not proof of the active EC2 configuration. Verify the active virtual host, upstream, TLS, body limit, and timeout read-only. No Nginx change is proposed here.

## 5. Build and verification results

- `npx prisma validate --config prisma.config.ts` (from `backend/`) — **PASSED**; local schema validation only, no database connection.
- `npm run build` — **PASSED** (`prisma generate && tsc`).
- `npm test` — **PASSED**; full suite rebuilt backend and completed all 16 test executables, including medical access, caregiver access, document upload, upload auth/parser errors, appointments, migration consistency, and staging preflight.
- Focused medical document upload test — **PASSED** with mocked Prisma/S3, including patient/caregiver ownership, permissions, S3 failure, invalid/oversized inputs, JPEG/PNG, and persistence failure.
- Focused medical access and caregiver medical access tests — **PASSED**.
- Focused doctor appointment test — **PASSED**.
- `node tests/medicalMigrationConsistency.test.cjs` — **PASSED**, 29 static assertions. Confirms migration ordering, expected columns/indexes/FKs, uploader backfill, and no destructive SQL in the new base-table migration.
- `git diff --check` — **PASSED**; Git printed only line-ending conversion notices for existing working files.

All tests use mocks/synthetic records. No live PostgreSQL, S3, EC2, PM2, Nginx, production API, or physical device was used.

## 6. Safe deployment sequence (not executed)

1. **Preflight only:** identify the exact EC2 release path, process name, Node version, active Nginx site/upstream, and currently deployed revision. Read process metadata without printing environment variables or restarting services.
2. **Database inventory only:** under the database owner's approval, capture a verified backup and read-only-check `_prisma_migrations`, `to_regclass`/`information_schema` for the three medical tables and expected columns/indexes/FKs. Specifically resolve whether `MedicalDocument` and `uploaderId` already exist and whether prior medical migration IDs are recorded.
3. Reconcile the missing base migration with the actual production schema/history. Do not apply the new migration as-is if the table or later migration state already exists. Validate any baseline/resolve plan against a production clone or isolated staging database.
4. Prepare staging with separate PostgreSQL, S3 bucket/role, JWT secret, CORS origins, and synthetic patient/caregiver accounts. Apply the reviewed migration sequence only to staging; test authorization, JSON routes, document upload/download, appointments, caregiver permissions, and health readiness.
5. Build a uniquely versioned backend release artifact and preserve the currently deployed artifact/config for rollback. Review the diff and migration SQL. Do not copy `.env`, credentials, or local data into the release bundle.
6. **After explicit production approval only:** verify backup completion and restore procedure; apply only the reviewed additive migration plan; deploy the built backend release through the confirmed PM2 application (never `pm2 restart all`); retain the same environment values and S3 bucket.
7. Smoke-test `GET /api/health` and `GET /api/health/ready`; then, using an authorized synthetic/test patient account, verify medical document list returns JSON, missing JWT returns 401, unauthorized caregiver returns 403, and no route returns an HTML 404. Test upload only with a non-production account/storage or an explicitly approved production test plan.

## 7. PM2 operation and rollback procedure (prepared, not run)

The repository has no PM2 ecosystem file or confirmed process name. On EC2, identify it first with `pm2 list` and inspect the selected process with `pm2 describe <confirmed-process-name>` without printing environment values. For a reviewed deployment, use the existing release procedure and reload only that process (for example `pm2 reload <confirmed-process-name>`); use `pm2 restart <confirmed-process-name>` only if reload is unsupported and the operator has an approved maintenance window. Never guess the name or restart all services.

Keep the previous backend artifact and release directory. If application smoke checks fail, switch the service back to the previous code artifact and reload only the confirmed process. Because the migrations are additive, **do not drop tables or roll back by deleting data**. Leave the added schema in place while reverting application code, provided the older code is compatible. If a migration partially fails or the old code is incompatible, stop and have the DBA choose a forward repair or verified database restore from the pre-deploy backup; do not attempt ad hoc SQL cleanup.

## 8. Risks and open questions

1. **Blocking:** actual production `_prisma_migrations` and schema are unknown; migration ordering and table existence must be reconciled before rollout.
2. Production `MedicalDocument` might exist out-of-band despite lacking a checked-in create migration. The uploader migration's success would imply it existed then, so history matters.
3. The patient-delete behavior was changed locally from cascade to restrict. If a manually created production FK currently cascades, a separate reviewed FK migration may be needed after introspection.
4. Active production PM2 process name, working directory, release strategy, runtime Node version, and current revision are not in the repository.
5. Active Nginx configuration and the production S3 role/bucket permissions were not checked in this task.
6. S3 upload and signed retrieval are mocked only; actual AWS verification remains outstanding.
7. No isolated staging database/bucket was provisioned or confirmed by this task.

## 9. Files changed for this readiness package

- `backend/prisma/schema.prisma` — patient document FK uses Restrict.
- `backend/prisma/migrations-postgresql/20261216000200_medical_documents/migration.sql` — new additive base table migration for review.
- `backend/tests/medicalMigrationConsistency.test.cjs` — static migration checks.
- `backend/package.json` — registers the migration consistency test in `npm test`.
- `SMRITICARE_MEDICAL_BACKEND_DEPLOYMENT_READINESS.md` — this report.

All prior uncommitted work was preserved. Nothing under `web/` was modified. No production changes, database operations, AWS changes, commits, or pushes were made.
