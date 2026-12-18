# SmritiCare Production Medical API 404 Investigation

**Date:** 2026-12-18
**Investigation type:** Local source/deployment-config review plus attempted unauthenticated, read-only production probes. No deployment, production database access, migration, upload, or infrastructure change was performed.

## Executive finding

**Likely cause: backend/client deployment mismatch.** The installed mobile client calls medical routes that are registered in the local backend. The user confirms that those backend changes have not been deployed, while the Android application has been updated. Therefore the production backend is expected to lack these newer endpoints, causing the mobile client to receive a route-level 404.

The production response itself could not be independently captured in this execution environment: DNS resolution for `smriticare-api.duckdns.org` failed here (`curl` exit 6), and the web inspection tool could not access the API URL. The app's displayed wording is the client mapping for HTTP 404, so the status is user-reported/client-inferred evidence; response body, content type, and the responding component remain unverified. I cannot determine whether production Nginx, Express, or another proxy emitted it without the live response or server logs.

## Endpoint called when Medical Help opens

The initial screen load calls `medicalApi.listDocuments(token, patientId)` in `src/screens/medical/MedicalHelpScreen.tsx`.

- Patient: `GET https://smriticare-api.duckdns.org/api/medical/documents`
- Caregiver with a selected patient: `GET https://smriticare-api.duckdns.org/api/medical/documents?patientId=<selected-patient-id>`
- Authentication: `Authorization: Bearer <JWT>` through the existing mobile medical request helper.

This is the endpoint most directly implicated by the error shown when opening the screen. The app message is produced by the shared HTTP handler when `response.status === 404`; it does not itself contain the response body.

## Upload endpoint

The upload method calls:

- `POST https://smriticare-api.duckdns.org/api/medical/documents/upload`
- Multipart fields include the selected file and medical metadata; the client sends the JWT bearer header.

The upload request is separate from the initial list request. If the 404 appears during screen loading, upload has not yet been called. The latest app maps HTTP 404 to “This SmritiCare service or item could not be found. Please update the app or contact support.”

## Local backend route status

**PASSED — present and mounted in local source.** `backend/src/app.ts` mounts `medicalRoutes` at `/api/medical`. `backend/src/routes/medical.routes.ts` applies JWT authentication and registers:

| Method | Local route | Purpose |
| --- | --- | --- |
| GET | `/api/medical/documents` | List documents |
| POST | `/api/medical/documents/upload` | Upload document |
| GET | `/api/medical/documents/:id` | Document detail |
| GET | `/api/medical/documents/:id/download` | Authorized download URL |
| PUT | `/api/medical/documents/:id` | Update metadata |
| DELETE | `/api/medical/documents/:id` | Soft archive |
| POST | `/api/medical/appointments` | Create appointment |
| GET | `/api/medical/appointments` | List appointments |
| GET | `/api/medical/appointments/:id` | Appointment detail |
| PUT | `/api/medical/appointments/:id` | Update appointment |
| DELETE | `/api/medical/appointments/:id` | Archive appointment |
| GET | `/api/medical/access` | Patient's caregiver grants |
| GET | `/api/medical/patients/:patientId/access` | Caregiver's permissions for a patient |
| POST/PUT/DELETE | `/api/medical/access/:caregiverId` | Grant, update, or revoke access |

Expected successful list response is HTTP 200 JSON `{ success: true, documents: [...] }`, including an empty array when no documents exist. A successful upload returns HTTP 201 JSON `{ success: true, document: ... }`. Missing/invalid authentication should return 401; authorization failures should return 403. The mobile client uses these same local paths.

The local `app.ts` registers this router before exporting the Express app. There is no custom final 404 handler shown in the local app file; an unmatched local Express route would fall through to Express's default response. This does not prove how production is configured.

## Production availability and response

- **Production medical routes available:** **NOT INDEPENDENTLY VERIFIED.** The user reports the medical backend changes have not been deployed. That strongly explains why the production API may not recognize the routes, but no live route response could be retrieved from this environment.
- **Production response status:** the app displays the client's 404-specific string; treated as reported evidence of a 404, not an independently captured HTTP response.
- **Production response body/content type/headers:** **NOT VERIFIED**.
- **Responding component (Express/Nginx/other proxy):** **NOT VERIFIED**.
- **Production process revision and deployment history:** **NOT VERIFIED**. No deployment workflow or PM2 ecosystem configuration is present in the repository. `backend/deploy/README.md` says the active process manager and EC2 deployment paths are not identified by this repository. Local Git history is not evidence that a commit was deployed.

Read-only probes were attempted for `/api/health`, `/api/medical/documents`, `/api/medical/appointments`, and `/api/medical/access`. They did not reach the service because this environment could not resolve the hostname. No credentials were sent (the only authorization value used was a deliberately invalid synthetic token), and no request wrote data.

## Root cause assessment

1. **Confirmed from supplied project/deployment state:** the Android client was updated to use Medical Help endpoints, but the corresponding backend changes have not been deployed.
2. **Confirmed from local source:** the screen's first request is `GET /api/medical/documents`, and the local backend registers that exact path.
3. **Strongly indicated:** production still runs a backend revision without the Medical Help route, so the route lookup returns 404. This is consistent with the reported UI status.
4. **Unverified:** whether the 404 is generated by Express, Nginx, or another proxy, and whether every medical route is absent. A proxy rewrite, wrong upstream, or another production routing issue cannot be ruled out without response headers/body and server logs.

## Database migration finding

The local PostgreSQL migration directory contains:

- `20261217000100_medical_access_grants`
- `20261217000200_doctor_appointments`
- `20261217000300_medical_document_uploader`

The first two create their respective tables. The uploader migration alters `MedicalDocument` to add `uploaderId` and backfill it from `patientId`. **No checked-in PostgreSQL migration creates the base `MedicalDocument` table**, despite the Prisma model existing in `schema.prisma`. This is a confirmed repository migration-history gap. Production's actual schema state is unknown; the table may have been created out of band, but this was not checked.

Before deployment, establish production migration state using an approved, read-only migration/status review and a separate staging database. If `MedicalDocument` does not already exist, prepare and review an additive table-creation migration that precedes the uploader-column migration. Do not apply anything until the migration plan, backup, and approval gates are satisfied. Appointment and medical-access tables also need to be confirmed present before those APIs are enabled.

## Required backend release changes

The production backend needs a release containing the local route registration, controllers, services, authentication/authorization checks, and the structured upload parser responses. The local client and route paths match, so no mobile endpoint change is indicated by current evidence. No backend deployment or production configuration was changed during this investigation.

## Safe deployment sequence (future, approval required)

1. From the EC2 host, identify the running service, deployed revision, Nginx site/upstream, and application directory without printing secrets or restarting anything.
2. Capture the failed request's status, content type, safe response body, `Server`/`Via` headers, and timestamp from a test request with a valid authorized account; correlate with Nginx and application logs. Do not log JWTs, document contents, or patient identifiers.
3. Compare production route/revision and migration state with this repository. Verify any existing medical tables read-only; do not assume migration history equals live schema.
4. Prepare the missing additive `MedicalDocument` table migration if needed, alongside the grants, appointments, and uploader changes. Review all SQL and data-preservation effects; back up and restore-test an isolated staging database.
5. Deploy the backend to staging and verify authenticated list returns 200 JSON, missing auth returns 401, unauthorized access returns 403, and upload parser errors return structured 413/415. Use synthetic test accounts/files and isolated storage.
6. After explicit production approval, use a verified production backup and approved migration/deployment order. Apply only reviewed additive migrations, deploy the matching backend revision, and then perform authorized smoke tests. Do not restart PM2 until the actual active service and rollback plan are verified.

## Safety and completion status

- Production changes, migrations, uploads, and service restarts: **NOT PERFORMED**.
- AWS/S3 and `web/`: **NOT ACCESSED / NOT MODIFIED**.
- Patient data: **NOT ACCESSED OR MODIFIED**.
- Existing uncommitted changes: **PRESERVED**.
- Commit/push: **NOT PERFORMED**.

The actionable finding is the backend deployment mismatch reported for production, with the initial failing request being the medical document list endpoint. The exact live 404 emitter remains unverified because production DNS/HTTP access and EC2 logs were unavailable from this execution environment.
