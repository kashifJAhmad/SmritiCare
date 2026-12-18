# SmritiCare Backend Environment Audit

**Date:** 2026-12-16  
**Requested file:** `backend/env`  
**Scope:** Local, read-only inspection. No environment file was modified; no migration, database connection, or deployment was run.

## Result

| Check | Status | Finding |
|---|---|---|
| Exact file `backend/env` exists | FAILED | The requested path is absent. It is neither a file nor a directory in this checkout. |
| Requested file variables | BLOCKED | Values cannot be audited because the requested file is absent. No values from other files were substituted. |
| Does normal backend startup load `backend/env`? | FAILED | No code reference to that path exists. The backend imports `dotenv/config`, which uses dotenv’s default `.env` filename relative to the process working directory unless explicitly configured. |
| Does Prisma CLI config load `backend/env`? | FAILED | `backend/prisma.config.ts` also imports `dotenv/config`; it does not specify `backend/env`. |
| `backend/env` tracked by Git? | PASSED | `git ls-files -- backend/env` returned no tracked path. |
| `backend/env` excluded by Git? | FAILED | `git check-ignore` found no matching ignore rule. If this file is created with secrets, it would not be ignored by current Git rules. |
| Application database provider expected by code | PASSED | Prisma schema declares PostgreSQL and runtime creates Prisma’s `PrismaPg` adapter. |
| Database provider configured by requested file | NOT VERIFIED | No `backend/env` exists, so there is no target/provider to identify from that file. |
| Values in current terminal environment | NOT CONFIGURED | None of the requested variable names were present in the inspection shell. This shell is not the backend runtime and does not establish what a deployed process has configured. |

## Variable-by-variable status for `backend/env`

All variables below are **UNAVAILABLE — requested file absent**:

- `DATABASE_URL`
- `DIRECT_URL`
- `JWT_SECRET`
- `NODE_ENV`
- `PORT`
- `HOST`
- `AWS_REGION`
- `AWS_PROFILE`
- `S3_BUCKET_NAME`
- `CORS_ORIGINS`
- `BACKEND_PUBLIC_URL`

The application code’s defaults are not evidence that these values are configured. For example, the HTTP server defaults to port `5000` and host `0.0.0.0`; S3 configuration has code defaults for region/bucket. No secret or connection value was read or recorded for this audit.

## Environment loading evidence

- `backend/src/server.ts` imports `dotenv/config`, then reads `PORT` and `HOST` from `process.env`.
- `backend/src/config/database.ts` imports `dotenv/config`, reads `DATABASE_URL`, and constructs `PrismaPg`.
- `backend/prisma.config.ts` imports `dotenv/config`; Prisma CLI URL selection is `DIRECT_URL` first, then `DATABASE_URL`.
- `backend/src/app.ts`, authentication and storage services read their respective settings from `process.env`.
- `backend/scripts/start-staging.cjs` and `backend/scripts/run-staging-migrate.cjs` explicitly load `backend/.env.staging`. These staging scripts do not load `backend/env`.
- The only environment-named files found at the backend root are `.env` and `.env.example`. This audit did not inspect or substitute their values for the specifically requested file.

## Database provider conclusion

The **application expects PostgreSQL**. The actual database provider and host intended by `backend/env` cannot be identified because that file does not exist. This result does not establish the production database provider or the contents of the separate local `backend/.env` file.

## Git protection recommendation

`backend/env` is not tracked, but it is also **not ignored**. Before storing credentials in a file with this exact name, add an explicit `backend/env` entry to `.gitignore` and confirm `git check-ignore -v backend/env` matches. Do not put secrets in a report, source file, or command history.

## Changes and operations

No files were changed except this audit report. No credentials were exposed. No database was contacted; no migrations or deployment were performed.
