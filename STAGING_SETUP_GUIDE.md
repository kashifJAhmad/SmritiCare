# SmritiCare staging setup guide

**Status:** Preparation only. No AWS, Supabase, Vercel, or staging resources were created. No migration was run.

## Why staging is required

The caregiver migration adds tables and columns, and the feature tests need patient/caregiver accounts plus media storage. Use an isolated staging stack. Never copy production patient records, memories, reminders, game scores, GPS history, S3 media, JWT secret, or database credentials into it.

## Repository configuration discovered

Backend reads `DATABASE_URL`, `JWT_SECRET`, `PORT`, and `HOST`; S3 uses `AWS_REGION` and `S3_BUCKET_NAME` and the AWS SDK default credential chain; CORS reads `CORS_ORIGINS`. Prisma uses `DIRECT_URL` (or falls back to `DATABASE_URL`) for migration commands. Web reads only `VITE_API_BASE_URL` for API origin. No AI-provider environment variable was found in the inspected backend/web source.

The current S3 service has a production bucket fallback if `S3_BUCKET_NAME` is missing. **Do not launch a staging backend with the regular `npm start` command.** The new `npm run start:staging` launcher loads only `.env.staging` and validates the database project identity, bucket prefix, environment, JWT length, and CORS/API origins before starting the server. It does not print secrets and does not make a database/AWS request during its check.

## Required isolated resources

1. Create a separate Supabase project for staging, preferably in the same region as production for representative latency. Record its unique project reference. Do not use a production connection string.
2. Create a dedicated private S3 bucket whose name starts with `smriticcare-staging-`. Block all public access. Use a staging-only IAM identity or a dedicated staging EC2 instance role with access only to this bucket. Do not reuse the production bucket or production access keys.
3. Use a separate backend host/process for staging. Prefer a separate EC2 instance. If hosting on shared infrastructure is unavoidable, isolate the OS user, deployment directory, PM2 process, port, Nginx virtual host, IAM role, and log files; do not share production `.env` or PM2 state. Use a staging HTTPS API hostname and TLS.
4. Use a staging web origin. Configure the Vercel environment variable `VITE_API_BASE_URL` only for Preview/staging deployments. Keep the Production scope pointed at the production API.
5. Create staging-only patient and caregiver accounts with synthetic information. Never use production accounts or patient data.

## Configure the backend locally

1. Copy `backend/staging.env.example` to `backend/.env.staging`.
2. Fill in the staging Supabase project reference, staging pooler URL, direct URL, unique JWT secret, staging-only AWS region/bucket, exact staging CORS origin, and staging HTTPS API URL. Do not paste these values into chat or commit the file.
3. Generate a distinct staging JWT secret locally in PowerShell:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```

   Put its output directly into the local `backend/.env.staging` file. Do not include the output in a report or terminal transcript.
4. Verify that `backend/.env.staging` is ignored by Git:

   ```powershell
   git check-ignore backend/.env.staging
   ```

5. From `backend`, run the config-only check. It validates targets without connecting to PostgreSQL or AWS:

   ```powershell
   Set-Location D:\GitHub\SmritiCare\backend
   npm run test:staging-config
   $env:DOTENV_CONFIG_PATH = '.env.staging'
   node scripts/start-staging.cjs --check
   ```

   The check must pass before any staging migration or server start. It rejects the known production Supabase project reference, production S3 bucket, production API/website origins, wildcard CORS, missing values, and template placeholders. It prints only generic status and variable names.
6. Build the backend and apply the repository migrations **only to the verified staging project**. The migration folder has the initial schema followed by the caregiver additions. Do not run these commands unless `node scripts/start-staging.cjs --check` passed in the same shell after selecting `.env.staging`:

   ```powershell
   npm run build
   npm run migrate:staging
   ```

   `migrate:staging` independently loads `.env.staging`, re-runs the isolation checks, and then invokes Prisma. Review the SQL and target identity first. Never point a staging command at production.
7. Start the staging backend only through the guarded launcher:

   ```powershell
   npm run start:staging
   ```

   The launcher uses port `5001` and loopback by default if those values are omitted. On a staging EC2 host, set the intended port/host in the local staging file and keep port 5000/production process separate.

## Configure the web preview

Copy `web/staging.env.example` to an ignored local `.env.staging.local` if developing locally, or configure `VITE_API_BASE_URL=https://<staging-api-host>` in the Vercel Preview environment only. `VITE_` variables are public and must never contain secrets. Set backend `CORS_ORIGINS` to exact staging web origins only. Do not use `*` or add the production website origin to staging.

## Staging data and media rules

- Use synthetic test identities and content only.
- Use only the staging database and staging S3 bucket.
- Keep the staging bucket private and use signed URLs through the backend.
- Disable or point AI integrations to test providers if such integrations are added later; no AI key variable is currently read by inspected web/backend code.
- Delete staging test accounts/data only after the test run is complete and after confirming the target is staging.

## Current blockers

- No staging Supabase project/API host or staging AWS bucket/role is configured in this workspace.
- `backend/.env` exists, but its contents were not printed or used for staging. Do not reuse it as staging configuration.
- No staging migration or end-to-end test has been executed.
- Vercel Preview staging variables and origin are not verified.

## Preparation checks actually run

- Backend regression suite, including the staging isolation validator: PASS.
- Placeholder validator rejects production database identity, production bucket, wildcard CORS, and unresolved placeholders: PASS.
- `node scripts/start-staging.cjs --check`: safely blocked because `.env.staging` is not configured; no DB/AWS request was made.
- `npm run migrate:staging`: safely stopped before invoking Prisma for the same missing-file reason; no migration was run.
- Staging API, DB persistence, S3, Vercel Preview, and cross-platform E2E: NOT TESTED.

Once separate resources are configured, run the staging checklist in `STAGING_VERIFICATION_CHECKLIST.md` before requesting any production migration/deployment.
