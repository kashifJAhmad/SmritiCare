# Production Infrastructure Verification Report

**Inspection date:** 2026-12-16  
**Repository commit inspected:** `a33d76ba1b0b0019dd6b98b23ed188273d13c7bb`  
**Scope:** Updated after a further local configuration audit. No database, AWS resource, production environment, Vercel setting, deployment, or Git history was changed.

## Summary

| Area | Status | Finding |
|---|---|---|
| Application database provider | PASSED | Prisma schema and runtime adapter expect PostgreSQL. |
| Local backend database target | PASSED (URL syntax/identity only) | Current ignored `backend/.env` has PostgreSQL URLs for Supabase; the pooler and direct URL match the expected project. PostgreSQL client parsing passed. No database connection was attempted in this audit. |
| Production database target | NOT VERIFIED | No production host environment or secure production runtime inspection was available. Local `.env` must not be treated as evidence of the EC2 runtime. |
| Supabase references | PASSED | Supabase PostgreSQL is referenced in the tracked example configuration, current migration setup/history, and project deployment documentation. |
| AWS CLI/profile | PASSED | AWS CLI 2.38.1 and profile `Kashif` are present; configured region is `ap-south-1`; access and secret credential fields are configured locally. Their validity was not established. |
| AWS STS and S3 network access | BLOCKED | STS and S3 read-only calls could not reach AWS due local network/DNS failure. This does not establish that the resources or credentials are invalid. |
| Vercel deployment | NOT VERIFIED | No connected Vercel tools, Vercel CLI, or local `.vercel/project.json` were found. Deployment/build status and Vercel environment values cannot be inspected from this environment. |
| Production verification | BLOCKED | No production host/runtime access or Vercel integration is available from this session. |

## Database identification

### Application expectation — PASSED

- `backend/prisma/schema.prisma` sets the datasource provider to `postgresql`.
- `backend/src/config/database.ts` uses `PrismaPg` and reads `DATABASE_URL`; startup reports a missing PostgreSQL URL if it is absent.
- `backend/prisma.config.ts` uses `DIRECT_URL` first and otherwise `DATABASE_URL` for Prisma CLI commands. The configured migrations directory is `prisma/migrations-postgresql`.
- The backend example file, `backend/.env.example`, describes PostgreSQL URLs copied from Supabase’s project connection panel. It uses placeholders, not credentials.
- Git history includes commit `90844dd` (“Configure Supabase backend and clean project”) and later PostgreSQL/Prisma configuration commits. Current schema and migration files are PostgreSQL-specific.

### Local configuration — PASSED (limited)

- Both local `DATABASE_URL` and `DIRECT_URL` are present and parse using the installed PostgreSQL client when run from `backend`.
- `DATABASE_URL` is a Supabase session-pooler URL in `ap-southeast-1`; `DIRECT_URL` is the direct host for the expected Supabase project `yzqxcbfglacrqaoyeoef`.
- The known password slash is represented as `%2F`; the encoded password contains no raw slash and no `%252F` double-encoding pattern was detected. No password was displayed.
- No database connection, credential check, Prisma migration status, or schema query was performed during this audit. URL parsing is not connectivity verification.
- The local backend loads `.env` through `dotenv/config` from the process working directory. The separate staging scripts explicitly load `backend/.env.staging`; that file is absent.

Local URL parsing passed, but this does not verify live database reachability or credentials. Do not run a production migration until the active EC2 target and migration state are checked read-only and the required production approval is obtained.

### Production-versus-development difference — NOT VERIFIED

The repository does not contain the EC2 process manager’s actual environment, nor is the EC2 host available for read-only inspection here. Production could have a different `DATABASE_URL` from the local ignored `.env`; this report cannot confirm which database the active process uses. No claim is made that production has changed databases.

## AWS verification

- AWS CLI is installed: version `2.38.1`.
- Local profile `Kashif` exists and reports region `ap-south-1`.
- AWS CLI configuration reports that access-key and secret-key fields are configured. Their values were not printed or recorded. Credential correctness and authorization are **NOT VERIFIED**.
- The AWS profile’s config block exists. No environment-based AWS credential variable names were present during inspection.
- `Resolve-DnsName sts.ap-south-1.amazonaws.com` failed with a Windows network/DNS exception.
- `Test-NetConnection sts.ap-south-1.amazonaws.com -Port 443` returned `False`.
- AWS STS HTTPS/CLI identity request failed because the endpoint could not be reached. Since DNS/TCP failed before a signed AWS response, this is classified as **network/DNS failure**, not an authentication rejection.
- No AWS resources were created, changed, or deleted.

Recommended local diagnostics (safe and read-only):

```powershell
Resolve-DnsName sts.ap-south-1.amazonaws.com
Test-NetConnection sts.ap-south-1.amazonaws.com -Port 443
aws configure list --profile Kashif
aws sts get-caller-identity --profile Kashif
```

Run the last command only after DNS and outbound HTTPS work. Do not share its output if it includes account identifiers you consider private.

## Vercel deployment verification

**Status: NOT VERIFIED.** No Vercel connector was available to this session, `vercel` CLI was not installed, and there is no local `.vercel/project.json`. The repository has a Vercel SPA rewrite in `web/vercel.json`, but that proves configuration exists, not that a deployment completed.

Manual dashboard checks:

1. Sign in to Vercel and open the SmritiCare project (expected project URL is under the `kashifjahmad` account).
2. Open **Deployments** and select the latest deployment marked **Production**.
3. Confirm its source branch is `main` and its commit SHA is `a33d76ba1b0b0019dd6b98b23ed188273d13c7bb` (or a later commit if another authorized push has occurred).
4. Confirm the deployment status is **Ready**; open **Build Logs** and check the install/build completed without errors.
5. Confirm the production domain `smriti-care-pi.vercel.app` is assigned to that deployment and opens successfully.
6. Under **Settings → Environment Variables**, verify required public web configuration is present for Production, especially `VITE_API_BASE_URL`. Do not send secret values in chat or include them in this report. Confirm the production API origin has matching exact CORS allowlisting on the backend.
7. Do not press Redeploy or edit environment settings during this verification.

## Infrastructure consistency and uncertainties

1. **Expected architecture:** Vercel hosts `web/`; the existing Express API runs on EC2 behind Nginx/HTTPS; Supabase PostgreSQL is the shared database; private patient media remains in S3. React Native clients and web clients use the same HTTPS backend and JWT identity system.
2. **Local database configuration:** local `backend/.env` targets the expected Supabase project and parses correctly, but local-to-production runtime equality remains unverified.
3. **Production runtime unknown:** neither EC2’s active environment nor PM2 process configuration has been independently inspected in this session.
4. **AWS access unknown:** profile credentials are configured, but network/DNS blocks STS and EC2 verification. Credential validity, IAM authorization, instance identity, and deploy mechanism remain unknown.
5. **Vercel status unknown:** the latest production deployment commit, logs, domain assignment, and environment-variable presence remain unverified.
6. **Production migration state unknown:** no production database connection or migration status query was performed. Do not run a migration until the intended Supabase project is confirmed from the secure production runtime and its migration state is checked read-only.
7. The repository contains a deployment runbook, not an automated EC2 deployment workflow or checked-in PM2 ecosystem configuration.

## Required corrections and safe next steps

1. Restore DNS and outbound TCP/HTTPS access to `sts.ap-south-1.amazonaws.com` from the workstation (check VPN, firewall, proxy, DNS resolver, and network policy). Retry caller identity only after endpoint reachability succeeds.
2. Confirm with the AWS Console or authorized EC2 session which database host the live PM2 process uses. Inspect only the parsed hostname/project identity; never print environment values. Do not infer production configuration from the local `.env`.
3. For local development, prefer a dedicated development/staging PostgreSQL project rather than production data. Keep `backend/.env` ignored and private. Do not run migrations against the currently configured project until its environment is explicitly classified and approved.
4. Confirm the intended production Supabase project ID in the Supabase dashboard and compare it to the secure EC2 runtime’s parsed database endpoint before any migration. Do not infer the EC2 runtime target from the local file.
5. Verify Vercel deployment and production settings using the steps above. A successful Git push does not prove the Vercel build or backend connectivity succeeded.
6. Once these checks pass, prepare a separate reviewed release plan covering the database migration, compatible backend deployment, health/readiness verification, and web deployment. Keep production migration and deployment as explicit operations with backups and rollback steps.

## Changes made

Only audit documentation was corrected to reflect the verified current local `.env` parse result. No environment file, credentials, production data, AWS resources, Vercel settings, database schema, deployment, or Git history was modified.
