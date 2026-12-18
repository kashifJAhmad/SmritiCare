# SmritiCare Login Request Failure Report

**Date:** 2026-12-17  
**Production website:** `https://smriti-care-pi.vercel.app`  
**Production API:** `https://smriticare-api.duckdns.org`

## Finding

The reported `net::ERR_FAILED` after approximately 15 seconds is consistent with the mobile authentication client reaching its explicit **15,000 ms AbortController timeout**. That behavior explains the duration, but does not by itself identify why the particular request receives no response.

The API address is not the cause found in code: the mobile production API constant validates to `https://smriticare-api.duckdns.org`; the web client reads `VITE_API_BASE_URL`; the public Vercel JavaScript bundle embeds the expected HTTPS host. The login endpoint is mounted as `POST /api/auth/login`, and both web and mobile send JSON `{ email, password, role }`. The backend expects and validates those fields, queries `User` by normalized email, checks bcrypt, validates the requested role, signs the JWT, and serializes the profile image reference.

## Production-safe endpoint evidence

Read-only checks were run against the production endpoint without credentials or patient data:

| Check | Result |
|---|---|
| `GET /api/health` | HTTP 200, JSON, 0.09–0.50 seconds |
| `OPTIONS /api/auth/login` from `https://smriti-care-pi.vercel.app` | HTTP 204, approximately 0.05–0.09 seconds |
| `POST /api/auth/login` with `{}` | HTTP 400 JSON validation response, approximately 0.05–0.08 seconds |
| HTTPS host in public production Vercel bundle | Correct DuckDNS API origin |

The observed response headers included `Server: nginx/1.24.0 (Ubuntu)` and `X-Powered-By: Express`. The live API returned `Access-Control-Allow-Origin: *` for these probes. This differs from the repository's exact-origin CORS allowlist implementation and indicates that deployed configuration/code is not identical to the inspected source, or a proxy is altering headers. It is not evidence that CORS caused the reported browser failure: preflight succeeded and the empty-body POST reached Express and returned JSON.

The same anonymous tests cannot establish that a real login succeeds. No credentialed production request was sent, and no production data was changed.

## Request contract

The web and native clients both send:

- **URL:** `https://smriticare-api.duckdns.org/api/auth/login`
- **Method:** `POST`
- **Headers:** `Content-Type: application/json`; web also sends `Accept: application/json`
- **Body:** `{ "email": "…", "password": "…", "role": "PATIENT" | "CAREGIVER" }`
- **Mobile timeout:** 15 seconds via `AbortController`
- **Authorization:** not required for public login

The password is sent only over HTTPS and is not logged by the client change. Mobile error handling never includes the raw fetch error, which might contain environment details.

## Root cause status

**Confirmed client-side behavior:** the native client's timer aborts the request at 15 seconds; the UI previously showed the generic network failure for this abort. The web client separately treats a fetch rejection as a network/CORS/TLS failure.

**Underlying production cause of the live browser `net::ERR_FAILED`: NOT VERIFIED.** The health, preflight, and invalid-body checks all completed promptly, so they do not reproduce the failure. A valid-login request may exercise database lookup, bcrypt comparison, JWT signing, and profile-image URL serialization; without authorized test credentials and production PM2/Nginx logs, it is not possible to distinguish a slow database/auth operation, S3 URL serialization delay, transient browser-to-API network issue, browser extension/VPN interference, or a different deployed process/configuration. No such cause is asserted here.

## Changes made

- `src/services/auth.ts`: added structured authentication errors for configuration, timeout, network failure, invalid credentials, server errors, other HTTP rejections, and unreadable response bodies. The timeout now explicitly says it is 15 seconds. HTTP 401 and 5xx responses are distinguished from requests that receive no HTTP response.
- `src/services/__tests__/auth.test.ts`: added tests for the native login URL/method/JSON contract, token storage after success, invalid credentials, server errors, network failures, and the 15-second timeout.

No backend, production environment, database, Nginx, AWS, or Vercel setting was modified. No commit or push was made.

## Verification

| Check | Result |
|---|---|
| Mobile TypeScript `npx tsc --noEmit` | **PASSED** |
| Mobile Jest | **PASSED** — 6 suites, 24 tests |
| Backend build and tests (`npm test`) | **PASSED** — build succeeded; 8 test scripts passed |
| Web TypeScript check | **PASSED** |
| Web production build | **PASSED** |
| Android standalone debug build | **PASSED** — JS bundle embedded; package `com.kashif00.SmritiCare`, version code 7/version 1.5.1; APK signature valid |
| Android debug APK install/login test | **NOT TESTED** — no authorized test account was available; the user's current app session remains at sign-in |
| Valid credentialed production login | **NOT TESTED** — no authorized credential was used |

Debug APK path: `android/app/build/outputs/apk/debug/app-debug.apk`. Build output emitted an Android SDK XML tooling-version warning and Gradle deprecation warnings, but completed successfully. Existing APKs and release signing configuration were not modified.

## Remaining evidence needed to identify the production cause

1. Reproduce from the affected browser and record the exact **Request URL**, initiator, request payload field names (redact values), **Origin**, **Remote Address**, timing phases, and whether the browser reports a failed preflight or failed POST. Do not share the password or cookies.
2. Compare the Vercel deployment's associated Git commit and Production `VITE_API_BASE_URL` value (value may be shown as the public URL; no secrets are involved).
3. Correlate the failure timestamp with the production Nginx access/error logs and PM2 application logs. Check whether `/api/auth/login` reached Express and whether it ended in a 2xx, 400, 401, 500, or no response. Keep credentials and tokens redacted.
4. If a successful valid-login test is needed, use a dedicated authorized test account in an isolated staging database/backend. Do not create a test account in production without explicit approval.

Until a valid login succeeds or a timestamp-correlated production log identifies the failure, the login issue is **not declared fixed**. This report only makes the client's existing timeout and request failures understandable and distinguishes them from HTTP authentication/server responses.
