# SmritiCare Test Report

**Run date:** 2026-12-17

## Automated checks

| Area | Command | Result |
|---|---|---|
| Backend | `npm test` in `backend/` | PASS: Prisma client generation, TypeScript build, and all configured suites, including media upload idempotency, S3/storage mocks, authorization, caregiver, cognitive, CORS, sync ownership, and staging preflight |
| Mobile TypeScript | `npx tsc --noEmit` | PASS |
| Mobile Jest | `npm test -- --runInBand` | PASS: 7 suites, 27 tests |
| Web TypeScript | `npm run typecheck` in `web/` | PASS |
| Web production build | `npm run build` in `web/` | PASS: Vite generated `web/dist/` |
| Patch whitespace | `git diff --check` | PASS; Git reported line-ending normalization warnings only |

The mobile repository tests cover three server tombstone/cache cases. The backend media upload tests mock database and S3 behavior; they do not prove real storage transfer.

## Not run / blocked

- Staging database-backed Web↔Android integration: NOT TESTED; staging resources/accounts are absent.
- Real S3 upload, signed URL retrieval, and expiration: NOT TESTED.
- Browser interaction tests: NOT TESTED; web was built only.
- Physical Android test: NOT TESTED; device was not confirmed through ADB.
- Android Gradle debug build: BLOCKED in this cycle before compilation. Gradle could not access the wrapper distribution lock file under `D:\.gradle\wrapper\dists\gradle-9.3.1-bin\...` (`FileNotFoundException` / `Access is denied`). No APK was produced.
- Production API/database/S3 verification: NOT TESTED; no production experiment was made.

No test result above should be interpreted as proof of production synchronization.
