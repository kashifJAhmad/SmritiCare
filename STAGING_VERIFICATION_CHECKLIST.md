# SmritiCare staging verification checklist

Run only against a separate staging database, backend, web preview, and private staging S3 bucket. Use synthetic patient/caregiver accounts. Do not use production records.

## Preflight

- [ ] `backend/.env.staging` exists locally and is ignored by Git.
- [ ] `node scripts/start-staging.cjs --check` passes and prints no secret values.
- [ ] Staging Supabase project ref differs from production.
- [ ] `DATABASE_URL` and `DIRECT_URL` both identify that staging project.
- [ ] `S3_BUCKET_NAME` is a dedicated private staging bucket; public access is blocked.
- [ ] The staging AWS role/profile can access only the staging bucket.
- [ ] `NODE_ENV=staging`; JWT secret is unique to staging.
- [ ] CORS lists only exact staging web origins.
- [ ] Vercel Preview `VITE_API_BASE_URL` points to staging; Production scope remains unchanged.
- [ ] SQL migration target/SQL reviewed; migration has not been run against production.

## Schema and backend

- [ ] `npx prisma validate` passes.
- [ ] Apply repository migrations to the staging database only, after target preflight.
- [ ] Confirm migration status and expected schema/tables in staging.
- [ ] Backend `/api/health` and `/api/health/ready` respond as implemented.
- [ ] Logs contain no secrets, raw JWTs, or patient media URLs.
- [ ] Verify staging backend startup refuses production DB/bucket/origin configuration.

## Patient/caregiver workflows

Use new staging-only users and record non-sensitive IDs for correlation.

- [ ] Patient and caregiver can register/login against staging only.
- [ ] Caregiver sends a connection request; it remains pending and grants no patient data access.
- [ ] Patient accepts with caregiver access consent enabled; the accepted link persists.
- [ ] Patient rejects another request; caregiver cancels a pending request; status persists.
- [ ] Verify caregiver cannot access a patient before acceptance, after rejection, or after disconnect.
- [ ] Verify caregiver cannot read another unrelated patient.
- [ ] Disconnect; verify API immediately rejects patient-scoped reads and the other client refreshes.
- [ ] Reconnect through the supported consent workflow.

## Shared data and media

- [ ] Create a caregiver memory for the selected patient; verify patient ownership and creator attribution in staging DB/API.
- [ ] Upload synthetic photo/audio; verify private staging S3 object and signed retrieval; do not make bucket public.
- [ ] Edit and soft-delete memory; confirm both client views update and deletion cleanup behavior is queued safely.
- [ ] Create/edit/complete/delete patient reminders and verify patient-side state.
- [ ] Add/edit/archive a private observation; inspect its audit entries; verify another caregiver and the patient cannot read private notes.
- [ ] Add/correct a caregiver assessment; verify audit history and ensure original game-generated results cannot be edited by caregiver APIs.
- [ ] Submit a consented GPS history record with a stable test ID; verify duplicate submission is idempotent and unauthorized reads fail.

## Cross-platform and offline

- [ ] Perform each supported mutation from Web; confirm persisted backend record; refresh Android and verify the same ID/content.
- [ ] Repeat Android → backend → Web for requests, memories, reminders, assessments, observations, and GPS records.
- [ ] Test disconnect from both clients and verify server authorization is revoked.
- [ ] On Android, queue supported offline work, terminate/reopen, restore network, and verify server-confirmed sync with no duplicates.
- [ ] Verify offline failures are shown as pending/failed rather than falsely marked synchronized.
- [ ] Verify patient-specific caches do not appear under another signed-in account.

## Evidence and exit criteria

- [ ] Save command outputs and test results with tokens, passwords, connection strings, and patient details redacted.
- [ ] Mark each case PASS/FAIL/NOT TESTED with endpoint/record evidence.
- [ ] Staging migration and all critical authorization/data tests pass before requesting production migration approval.
- [ ] Staging failure blocks production migration/deployment; do not silently waive it.
