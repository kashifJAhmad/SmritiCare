# SmritiCare Medical Help Production 404 Investigation

**Date:** 2026-12-18
**Production API:** `https://smriticare-api.duckdns.org`
**Repository revision:** `3b840716660a9fd42f6bd0ee9e92b6c48166ef77`

## Finding

The Android message is the mobile client's generic mapping for HTTP 404. The Medical Help document screen loads with `GET /api/medical/documents`; it obtains the stored bearer token and calls the existing authenticated request helper. The checked-in backend registers `/api/medical` in `app.ts`, puts `authenticate` on the medical router, and defines `GET /documents` on that router. Therefore the route exists in the specified source revision.

The strongest deployment explanation is that production is still running a backend build from before those routes were added. The last deployment attempt recorded for this repository explicitly did not deploy: AWS CLI had no credentials, no SSH key/agent was available, and the execution environment could not resolve the production host. Unless a separate deployment has occurred since that attempt, the running service cannot serve the medical routes. This is a confirmed deployment gap in the available work history, but the current EC2 process version could not be inspected in this session, so its live route table is not independently confirmed.

## Request path and failure interpretation

1. `MedicalHelpScreen.tsx` calls `medicalApi.listDocuments(token, patientId?)`.
2. `src/services/auth.ts` sends `GET /api/medical/documents` (optionally with `patientId`), using the authenticated request helper and `Authorization: Bearer ...`.
3. `backend/src/app.ts` mounts `medicalRoutes` at `/api/medical`.
4. `backend/src/routes/medical.routes.ts` applies `authenticate` and registers `GET /documents`.
5. The controller derives the actor from JWT middleware; the service checks patient/self or caregiver grant authorization before querying Prisma.
6. A missing endpoint at an older Express deployment or a proxy fallback can produce 404 before Prisma. A database table/permission problem follows controller error handling and is not expected to become the current list endpoint's 404.

The app's old 404 text incorrectly told users to update the app. That text has been corrected to say the server could not find the API route or record and to contact support if it persists. This improves diagnosis but does not add routes to the production server.

## Database and S3 evidence

Supabase MCP confirms the medical tables exist. The `postgres` role used by the MCP session has `BYPASSRLS` and SELECT/INSERT privileges for the medical tables and appointments. The configured local session-pooler username follows the Supabase `postgres.<project-ref>` form, but the EC2 process's actual environment and effective DB role could not be read without SSM/EC2 access. Do not treat the MCP role check as proof of the EC2 session's credentials.

Supabase unified Postgres logs for the inspected 24-hour window had zero events matching `permission denied`; the coarse log aggregation found one event containing each medical table name and one RLS-related text match, which may include migration activity and is not enough to attribute to a live API request. Supabase logs do not provide PM2/Nginx logs. No S3 request was attempted.

## Production access and verification limits

- DNS resolution and requests from this execution environment to `/api/health`, `/api/health/ready`, `/api/medical/documents`, `/api/medical/access`, and `/api/medical/appointments` failed with `No such host is known`; no HTTP status or response headers were received here.
- `aws sts get-caller-identity` failed with `NoCredentials`.
- No SSM-specific tool/session is attached to this environment; no `.ssh` directory or SSH agent is available.
- PM2 logs, Nginx logs/config, EC2 deployed commit, Node version, production environment variable names, and production effective DB role were therefore not inspectable.
- Authenticated production listing/upload/download, appointments, caregiver authorization, database runtime access, and real S3 private access were not tested.

## Local correction and verification

- `src/services/auth.ts`: HTTP 404 no longer tells the user to update the app.
- `src/services/__tests__/auth.test.ts`: updated the 404 expectation.
- Mobile TypeScript check: passed (`npx tsc --noEmit`).
- Focused mobile auth tests: passed (12 tests).
- Backend build: passed.
- Full backend `npm test`: passed.

## Next required action

The source route is already present in the cited commit. The production fix is to deploy that tested backend revision using the authorized SSM workflow, then restart `smriticare-backend` only after the build is ready. This environment cannot execute that action until an authorized SSM session or AWS credential context is available. After deployment, verify `GET /api/health/ready`, then make a real authenticated `GET /api/medical/documents` using the Vivo app or a dedicated test account. Only after listing succeeds should upload/download be tested with synthetic records and a dedicated test object. Do not use a real patient record or delete existing S3 data.
