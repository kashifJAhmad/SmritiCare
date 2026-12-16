# GPS tracking test report

> The follow-up status section later in this report is the current result and supersedes earlier gap/status statements.

**Date:** 2026-12-16

## Implemented

- Additive `PatientLocationHistory` model and SQL migration include stable client record ID, patient ID, coordinates, accuracy, source, session, recorded time, and received time.
- Authenticated Android patient writes require patient role and enabled `gpsSharing`; location IDs are idempotent and timestamps are bounded to the last 30 days. Each history insert and latest-location update is transactional.
- Authorized caregiver history reads require active connection, caregiver access, and GPS consent, with a maximum 30-day query range and bounded result count.
- Web caregiver location page displays real stored history by date and opens a selected point in a map provider; it does not fabricate location data.
- Caregiver Android patient cards display the selected day's stored timeline and open selected points in a map provider.
- Android stores pending history in an account-scoped AsyncStorage queue and flushes when connectivity returns. It drops permanent 4xx failures and retains 408/429/5xx/network failures.
- Added `backend/scripts/location-history-cleanup.cron.example` and `npm run cleanup:location-history`; the script deletes only history older than 30 days and leaves latest `PatientLocation` rows unchanged.

## Verification

- Backend build/tests: PASS.
- Web typecheck/build: PASS.
- Android TypeScript/Jest: PASS.
- Prisma schema validation: PASS.
- Live GPS capture, caregiver authorization against a real database, offline queue on a phone, Android background behavior, and retention job execution: NOT TESTED.

## Outstanding

- Five-minute collection currently runs only while the patient app is foregrounded. A native Android background location foreground-service, restart recovery, and battery/permission handling still need implementation and physical-device QA. Five minutes is not guaranteed by Android.
- No EC2 cron has been installed. After separate production migration approval and deployment, install a reviewed schedule such as the supplied daily example and monitor its exit status.

No production records or location data were created, changed, or deleted during this work.


## Native background tracking follow-up — 2026-12-16

- Implemented a native Android location foreground service with persistent notification and location service type. It samples at a five-minute target interval while location callbacks are available; Android scheduling, GPS availability, permissions, battery policy, and device vendor controls can delay or prevent a sample.
- The service stores a bounded pending queue in app-private preferences, uses stable UUID IDs, retains original device timestamps, retries transient network failures, and sends records to the same authenticated location-history API. Server-side consent is checked for every write, duplicate IDs are idempotent, and a server authorization denial stops tracking. Queue state is cleared on account switch.
- A boot/app-replacement receiver attempts to restore only when prior local authorization says enabled and runtime permissions are still granted. User force-stop, permission revocation, disabled GPS, and Android/vendor background restrictions may prevent automatic restart. No background operation runs after the service is explicitly disabled.
- Patient profile UI shows running/paused status, last uploaded timestamp, pending count, and settings access. Explicit server consent is checked before enabling; disabling sends consent change before local stop.
- Added `ACCESS_BACKGROUND_LOCATION`, location foreground-service permissions/type, and `POST_NOTIFICATIONS` runtime behavior. The app requires the ongoing notification permission for this implementation.

### Verification

- TypeScript: PASS. Backend service tests, web build and mobile Jest results are in the feature report.
- Android Kotlin compilation (`:app:compileDebugKotlin`): PASS. No APK was built.
- Physical-device permissions, background sampling interval, reboot, app termination, GPS interruption, battery optimization, and upload/retry behavior: NOT TESTED; adb device enumeration did not complete.
- Staging API persistence, map/history cross-client view and 30-day cleanup: NOT TESTED. No staging configuration was available and no production writes or migrations were made.
