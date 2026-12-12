# SmritiCare Authentication Test Report

Date: 2026-12-12

## Source-level flow checked

- Patient signup calls the existing `patientSignup` wrapper, which sends `POST /api/auth/signup` with `fullName`, `email`, `password`, `role: PATIENT`, and optional `age` and `language`.
- Patient login calls the existing `patientLogin` wrapper, which sends `POST /api/auth/login` with `email`, `password`, and `role: PATIENT`.
- The service requires both `token` and `user` in the response, then saves the JWT and authenticated user ID. The app persists the patient role and restores the stored session through the existing current-user flow.
- Ref-based submit guards were added to prevent repeated signup or login requests while a request is in flight.

## Tests actually run

- `npx tsc --noEmit` — PASS.
- `npm test -- --runInBand --watch=false` — PASS: 1 Jest suite, 2 tests. The tests cover auth-session token save/read and session clearing.

## Not tested

- Signup, login, session restoration after app restart, and logout were not run through the Android UI.
- No production credentials or authenticated test account were available to this run, and ADB could not start. No account was created and no production database data was changed.
- The user's earlier API registration/login checks are noted as prior user-reported results; they were not repeated in this run.

The source contracts and local auth-storage tests passing do not prove the production UI flow works on a device. Device testing with an authorized test account is still required.
