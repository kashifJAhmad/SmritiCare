# SmritiCare Environment Configuration Audit

**Inspection date:** 2026-12-16  
**File audited:** `backend/.env` (read locally; secret values withheld)  
**Scope:** Read-only. No database connection, migration, deployment, environment edit, commit, or push was performed.

## Summary

- The backend code expects PostgreSQL. Both local database variables identify Supabase PostgreSQL; `DIRECT_URL` identifies the expected Supabase project `yzqxcbfglacrqaoyeoef`. This matches the intended project recorded in repository setup/staging validation, but does **not** prove the running production process uses the same file or database.
- A follow-up parse from the `backend` directory using the installed PostgreSQL client successfully parsed both URLs (host, port, and database metadata only). This confirms URL syntax, not network reachability, credentials, or database connectivity.
- `.env` is loaded through `dotenv/config` only when the process working directory is `backend`. There is no checked-in PM2 ecosystem configuration, and PM2 is unavailable on this workstation, so the production process's working directory and environment cannot be confirmed.
- Local AWS region and S3 bucket are configured. `AWS_PROFILE` and static AWS credential variables are absent from this file. A local AWS CLI profile named `Kashif` exists, but the app does not select it via this file; production's EC2 role is not verified here.
- `CORS_ORIGINS` is missing, which leaves the backend's browser-origin allowlist empty in a process using this file. `BACKEND_PUBLIC_URL` uses plain HTTP and a raw IP. The local web `.env` is absent; its example points to localhost. Vercel's deployed environment is not accessible for inspection here.
- `backend/.env` is ignored by Git and is not tracked.

## Variable audit

| Variable | Local `backend/.env` status / format | Used by | Further verification |
|---|---|---|---|
| `DATABASE_URL` | Configured; PostgreSQL scheme, Supabase session-pooler host and port 5432 detected; PostgreSQL client parsing **PASSED** | `backend/src/config/database.ts` via `PrismaPg`; runtime DB connection | Connection and credentials were not tested. Production runtime remains unknown. |
| `DIRECT_URL` | Configured; PostgreSQL scheme, direct Supabase host for expected project, port 5432 detected; PostgreSQL client parsing **PASSED** | `backend/prisma.config.ts` for Prisma CLI (preferred over `DATABASE_URL`) | Connection and credentials were not tested. Confirm actual production project's identity through its secure runtime before any migration. |
| `JWT_SECRET` | Configured; 64 characters; value withheld. Length alone does not prove randomness or rotation safety. | Auth service and JWT middleware | Verify production has its own secure value without displaying it; confirm secret-strength/rotation practices. |
| `NODE_ENV` | Missing | No explicit source assignment found; affects Node/dependency behavior | Set deliberately per runtime; verify process manager injects `production` on EC2 and `development` locally. |
| `PORT` | Configured as `5000`; numeric and within valid TCP port range | `backend/src/server.ts` | Confirm the PM2 listener and Nginx upstream on EC2. |
| `HOST` | Missing; server defaults to `0.0.0.0` | `backend/src/server.ts` | Confirm production bind address and security-group rules. For a loopback-only Nginx upstream, use loopback only after compatibility/cutover is verified. |
| `AWS_REGION` | Configured as `ap-south-1` | `backend/src/services/storage.service.ts` S3 client | Confirm the existing bucket is in that region. |
| `AWS_PROFILE` | Missing | AWS SDK default credential provider chain; no explicit profile selection in app source | Local CLI has a `Kashif` profile, but this file does not select it. Confirm how local SDK credentials resolve; verify production EC2 instance role and permissions separately. |
| `S3_BUCKET_NAME` | Configured; private SmritiCare bucket name present (value omitted here) | `backend/src/services/storage.service.ts` | Confirm bucket region, private access, and EC2 role permissions without listing or changing objects. |
| `CORS_ORIGINS` | Missing | `backend/src/app.ts`; empty allowlist means browser origins receive no CORS approval | Add exact required web origins in the correct runtime configuration; verify production preflight without enabling wildcard CORS. |
| `BACKEND_PUBLIC_URL` | Configured as HTTP with raw EC2 IP and port 5000; syntactically valid, unsuitable as the public HTTPS API origin | No runtime use found in backend source; present in staging validation/docs | If consumed by external clients or URLs, replace in the appropriate environment with the established HTTPS API domain. Verify consumers first. |
| `VITE_API_BASE_URL` | Missing from backend file; frontend setting does not belong in backend `.env` | `web/src/api/client.ts` reads Vite build-time configuration | `web/.env` is absent; `web/.env.example` uses localhost for development. Verify Vercel Production setting and deployment build environment in Vercel. |

### Database URI parsing note

The audit parsed both local URLs using the installed PostgreSQL client configuration parser without opening a network connection. Both parsed successfully. The provided password slash appears as a single `%2F` escape in each URL; no raw slash in the encoded password or `%252F` double-encoding candidate was detected. Credential text was never printed. A successful parse is not a connection test; do not infer that the Supabase project is reachable or that credentials are valid.

## Loading and working-directory audit

- `backend/src/server.ts` and `backend/src/config/database.ts` import `dotenv/config`.
- `backend/prisma.config.ts` imports `dotenv/config` as well.
- With dotenv's default behavior, `.env` is resolved relative to `process.cwd()`. Running backend scripts with `backend` as the working directory loads `backend/.env`; starting the same entry point from the repository root may instead look for a root `.env`.
- No production PM2 ecosystem file is present in the repository. PM2 itself is not installed on this workstation, so the EC2 process's `cwd`, injected variables, and restart configuration are **NOT VERIFIED**. PM2 does not itself prove dotenv loaded the right file; the Node process's working directory matters.
- `backend/scripts/start-staging.cjs` and `run-staging-migrate.cjs` explicitly load `backend/.env.staging`, validate isolation, and do not use `backend/.env` as the staging file.

## Development, staging, production separation

| Environment | Evidence and status |
|---|---|
| Local development | `backend/.env` exists, targets the expected Supabase project, and both PostgreSQL URLs parse with the installed client (no connection attempted). `NODE_ENV`, `HOST`, and CORS are missing. `web/.env` does not exist; the tracked example uses localhost. |
| Staging | Separate scripts require `backend/.env.staging`, a distinct Supabase project reference, unique JWT secret, staging-only S3 bucket, and non-production CORS/API URLs. That file was not found or inspected in this audit. Staging readiness is therefore not established. |
| Production | This local file contains an HTTPS-incompatible `BACKEND_PUBLIC_URL`, but it may not be the file/environment used by EC2. Active PM2 environment, production DB target, IAM role, Nginx, CORS, and Vercel values are **NOT VERIFIED**. Do not equate local `.env` with production. |

## Git security

- `git check-ignore -v backend/.env` matched `backend/.gitignore` (`.env`).
- `git ls-files -- backend/.env` returned no tracked file.
- Result: **PASSED** — the file is ignored and not tracked. No secrets were staged or committed.

## AWS credential assessment

- The `.env` has no `AWS_PROFILE`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, or `AWS_SESSION_TOKEN` entries.
- AWS CLI has a named local `Kashif` profile configured. Since `AWS_PROFILE` is absent, this does not by itself mean the Node AWS SDK will select that named profile; the normal default chain, a default profile, environment credentials, or an EC2 instance role may be used depending on runtime.
- This audit did not print credential material or make an AWS API request. Credential validity, S3 access, and production instance-role permissions remain **NOT VERIFIED**.

## Production comparison and recommendation

**Local DB target vs intended target:** the local pooler host is Supabase in `ap-southeast-1`; `DIRECT_URL` names the expected project reference. This matches the intended Supabase project documented in the repository. Local URL parsing passed, but no database connection was attempted and the actual EC2 process target is not available to compare. Therefore the actual local-versus-production match is **NOT VERIFIED**.

**Recommendation:** keep Supabase PostgreSQL as the intended provider; repair both local URLs by copying valid connection strings from the confirmed Supabase project and encoding special characters. Then verify with a read-only connection against a non-production environment. Before production migration, inspect the active EC2 process's parsed database host/project identity and confirm it is the intended Supabase project. Do not migrate while target identity or URI validity is uncertain. For AWS, use the EC2 instance role in production; explicitly select the `Kashif` CLI profile only for local development if required. Configure exact HTTPS CORS origins and the HTTPS API domain in the correct production environment, not by putting frontend variables in backend `.env`.

## Operations performed

Read-only file parsing, source/config inspection, Git ignore/tracking checks, and local AWS profile metadata checks only. No secrets were printed. No database was contacted, and no file, infrastructure, production data, deployment, or Git history was changed.
