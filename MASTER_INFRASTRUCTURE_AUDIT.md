# SmritiCare Master Infrastructure Audit

**Date:** 2026-12-16  
**Repository:** `main`, commit `a33d76ba1b0b0019dd6b98b23ed188273d13c7bb`  
**Approach:** Read-only production/staging checks; local builds and tests only. No production data, DB schema, AWS resource, DNS, Vercel setting, or deployed service was changed.

## Status summary

| Area | Status | Evidence / limitation |
|---|---|---|
| Application source and reports | PASSED | Current source reviewed. Requested caregiver, release, and bug reports exist except `DUCKDNS_EC2_CONFIGURATION_REPORT.md`. Previous reports were checked against source and tests. |
| Prisma database provider | PASSED | `backend/prisma/schema.prisma` uses PostgreSQL; backend creates `PrismaPg`. |
| Local database target | PASSED (configuration only) | `backend/.env` has pooler and direct PostgreSQL URLs for the expected Supabase project; PostgreSQL client parsing passed. Password slash is percent encoded; no likely double-encoded slash pattern was found. No DB connection was attempted. |
| Production DB identity/connectivity | NOT VERIFIED | The EC2 process environment cannot be inspected. Local config is not proof of production config. No production database query or migration status was run. |
| Staging | BLOCKED | `backend/.env.staging` is absent; no isolated staging database, backend, storage, or test accounts are configured. |
| DuckDNS/public API | BLOCKED | Workstation DNS resolution failed. Direct HTTPS attempts to both supplied IPs (`3.110.221.118` and `43.204.221.160`) could not connect. This does not prove the server is down. |
| EC2 identity/security group | BLOCKED | AWS STS cannot be reached from this workstation. Instance identity/state, inbound rules, and PM2 environment cannot be inspected. |
| Nginx | NOT VERIFIED | Repository contains placeholder bootstrap/HTTPS templates targeting `127.0.0.1:5000`; active EC2 Nginx config/certificate/logs are unavailable. |
| PM2 | NOT VERIFIED | No checked-in ecosystem file or local PM2 executable. EC2 process, `cwd`, Node path, environment, and logs were not inspected. |
| S3 | BLOCKED | Local config names the intended bucket/region; read-only S3 `HeadBucket` was blocked by AWS network/DNS. Bucket existence, private access, role, and object operations remain unverified. |
| Vercel | NOT VERIFIED | No connected Vercel tool, CLI, or `.vercel/project.json`; deployment commit/status/logs/domain/environment cannot be inspected. |
| Android device | BLOCKED | ADB starts, but `adb devices -l` reports no authorized device. No Logcat or install test is possible. |
| Web/mobile/backend automated checks | PASSED | Web typecheck and production build; mobile TS and 5 Jest suites/13 tests; backend build and test suite passed. |
| Final production release | BLOCKED | Native camera/gallery crash, production connectivity, staging E2E, production migration state, and physical-device verification remain unresolved. |

## Reports inspected

Present: `CAREGIVER_SYSTEM_AUDIT.md`, `CAREGIVER_DATABASE_MIGRATION_PLAN.md`, `CAREGIVER_FEATURE_IMPLEMENTATION_REPORT.md`, `WEB_ANDROID_SYNC_TEST_REPORT.md`, `GPS_TRACKING_TEST_REPORT.md`, `RELEASE_READINESS_REPORT.md`, `ENVIRONMENT_CONFIGURATION_AUDIT.md`, `INTERNAL_APK_BUILD_REPORT.md`, `PRODUCTION_INFRASTRUCTURE_VERIFICATION_REPORT.md`, `BACKEND_ENVIRONMENT_AUDIT.md`, `COGNITIVE_SCORE_SYNC_BUG_REPORT.md`, `MEMORY_GALLERY_CAMERA_CRASH_REPORT.md`, and `ANDROID_BUG_FIX_VERIFICATION_REPORT.md`.

Missing: `DUCKDNS_EC2_CONFIGURATION_REPORT.md`. Reports that say the local DB was Aiven or that current URL parsing fails were stale; they have been corrected where applicable using the current `backend/.env` parse result. Historical audit files are not evidence of current production state.

## Database and environment

- Prisma datasource and runtime adapter expect PostgreSQL.
- In `backend/.env`, `DATABASE_URL` parses as Supabase's session pooler and `DIRECT_URL` parses as the direct host for project `yzqxcbfglacrqaoyeoef`.
- Both use port 5432. The password's slash is represented as `%2F`; a slash is present after decoding, there is no raw slash in the encoded URL password, and no `%252F` candidate was detected. Values were never printed.
- PostgreSQL client construction parsed both strings successfully. This was not a network connection or credential verification.
- `backend/src/server.ts`, `backend/src/config/database.ts`, and `backend/prisma.config.ts` use `dotenv/config`. `.env` resolves relative to process working directory, so commands/PM2 need `cwd` set to `backend` for this file to load. PM2's actual `cwd` is unknown.
- `backend/.env` is ignored and untracked.
- Local `.env` omits `NODE_ENV`, `HOST`, `AWS_PROFILE`, and `CORS_ORIGINS`. The backend defaults host to `0.0.0.0`; its allowlist is empty if no process-level CORS value is supplied. Production may inject different values; this is unknown.
- Local `BACKEND_PUBLIC_URL` is HTTP and contains the previous IP `43.204.221.160:5000`. The source mobile production API constant is HTTPS at `smriticare-api.duckdns.org`. Do not assume the local URL is used by EC2; source search found no backend runtime use of `BACKEND_PUBLIC_URL`.
- The web API client requires HTTPS for production. `web/.env` is absent; `web/.env.example` points to localhost for development. Vercel's actual `VITE_API_BASE_URL` remains unknown.

## AWS, DNS, and service checks

- AWS CLI is installed and the local `Kashif` profile is configured for `ap-south-1`. `AWS_PROFILE` is absent from backend `.env`; app S3 code uses the AWS SDK default credential chain. Do not assume this means the Node process selects the named local CLI profile. EC2 should use its instance role; actual role and permissions were not verified.
- STS caller-identity and S3 `HeadBucket` calls could not reach AWS. The local DNS resolver also failed for DuckDNS and STS; TCP tests/direct endpoint attempts could not connect. This is classified as a workstation network/DNS block, not an authentication failure or proof that EC2/S3 is unavailable.
- DNS answer was not obtained, so the DuckDNS record could not be compared to either supplied public IP. The old address appears in the local URL and repository deployment notes; the new address was supplied by the user but not confirmed against EC2.
- Static source confirms `GET /api/health` checks process status and `GET /api/health/ready` executes `SELECT 1` and returns 503 if DB access fails. There is no Express root `GET /` route; default Express `Cannot GET /` is therefore consistent with an unregistered root path, not by itself proof the API is unhealthy.
- Health/API requests from this workstation could not reach the hostname/IP, so live results are **NOT TESTED**.
- Nginx templates use a placeholder hostname `api.YOUR_DOMAIN.com` and proxy to `127.0.0.1:5000`; they do not establish active server configuration or Certbot status.

## Vercel verification

The repository has `web/vercel.json` with an SPA fallback. No authenticated Vercel integration/CLI/project link is available, so the live deployment is **NOT VERIFIED**. To check without triggering deployment: Vercel dashboard → SmritiCare project → Deployments → open the latest Production deployment → compare commit SHA with the intended `main` commit → verify Ready and inspect Build Logs → confirm `smriti-care-pi.vercel.app` is assigned → Settings → Environment Variables, verify Production `VITE_API_BASE_URL` is the HTTPS API origin and contains no secrets. Do not click Redeploy or edit settings as part of this check.

## Required next checks

1. Restore workstation DNS and outbound HTTPS, then resolve DuckDNS and test the API. Compare resolved A record to the actual EC2 public/elastic IP in AWS Console.
2. In authorized AWS Console/SSM/SSH, inspect instance identity/state, attached security groups, active PM2 process metadata, `cwd`, Nginx config/certificate, and parsed environment metadata only. Never dump the raw environment.
3. Confirm the active production database host/project ID is Supabase project `yzqxcbfglacrqaoyeoef` before any migration. Then check migration state read-only and verify a restore-capable backup.
4. Verify the EC2 instance role and private S3 bucket permissions with read-only AWS calls after AWS connectivity is restored.
5. Verify Vercel deployment metadata and Production environment in the dashboard.
6. Configure a separate staging Supabase project, backend, S3 bucket, HTTPS origin, and synthetic accounts; run E2E there before production approval.

No production migration/deployment is authorized by this audit. The additive migration review is separately documented in `PRODUCTION_MIGRATION_REVIEW.md`; it must not be applied until the production target is verified and the explicit approval gate is completed.
