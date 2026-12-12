# Mobile Integration Test Report

## Test results

| Check | Result | Evidence / limitation |
|---|---|---|
| `npx tsc --noEmit` | PASS | Final source check completed with exit code 0 |
| `npm test -- --runInBand` | PASS | Jest: 1 suite, 2 tests passed |
| Profile-image recovery tests | PASS | 5 cases passed (successful response, signing recovery, unusable profile, timeout, unrelated upload error) |
| `npm --prefix backend test` | PASS | Backend build plus storage, deletion, profile image, and CORS tests passed |
| `git diff --check` | PASS | No whitespace errors |
| Production health/readiness recheck | NOT TESTED | DNS resolution for `smriticare-api.duckdns.org` was denied in this environment |
| Production signup/login/profile | NOT TESTED in this run | Earlier successful results are user-reported; no test credentials were available and no account was created |
| Production tasks, memories, contacts, games, alerts, sync, caregiver reads | NOT TESTED | No production data writes or test credentials; public API could not be resolved here |
| S3 upload and signed URL retrieval | NOT TESTED | No AWS/EC2 access and no production object changes |
| Android physical-device flow | NOT TESTED | `adb devices` failed because the ADB server could not start |
| Android standalone release | See final report | Gradle release build was attempted; signing/package result is recorded in the final report |

## Safety

No production user/account, task, memory, contact, location, or alert was created or changed. No database migration/schema operation, S3 write/delete, EC2 restart, or secret display occurred. Backend source and database configuration were not modified.

## Remaining verification

After installing a correctly signed APK on a test phone, run the checklist in `MOBILE_DEVICE_QA_REPORT.md` with a test account. Confirm the deployed EC2 commit and AWS role/bucket configuration separately before treating production upload or notification delivery as verified.
