# SmritiCare Security & Patient Privacy Audit (Phase 6)

## 1. Mobile Application Security
- **Production API Transport:** `src/constants/api.ts` enforces `https:` origin validation for production builds and rejects credentials, paths, queries, or fragments in the base URL.
- **Token Storage:** `src/services/authStorage.ts` currently stores JWT tokens in `AsyncStorage`. **Recommendation:** Migrate to `react-native-keychain` (Android Keystore) before public Play Store release.
- **Request Timeouts:** `src/services/auth.ts` enforces a `15000ms` `AbortController` timeout.

## 2. Backend & S3 Security (Verified via `npm --prefix backend test`)
- **JWT & Role Authorization:** Verified by `profileImage.service.test.cjs` — missing/expired JWTs are rejected; caregiver routes enforce `careAccess` consent.
- **AWS S3 Media Security:** Verified by `storage.service.test.cjs` and `memoryDeletion.service.test.cjs`:
  - Owner-scoped UUIDs and MIME-derived extensions.
  - Short-lived signed URLs; foreign S3 keys rejected.
  - Compensating S3 deletion on DB failure; retry queue for failed deletions.
- **CORS:** Verified by `cors.test.cjs`.
