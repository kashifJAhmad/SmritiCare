# Location Sharing Audit

## Root cause

The installed `react-native-geolocation-service` 5.3.1 package exposes its API as a default export. The compatibility wrapper imported the module as a namespace and invoked methods on that namespace. That does not match the installed package export and can produce “undefined is not a function”.

## Fixes made

- Import and call the actual default export for current location, watching, and clearing a watch.
- Request Android FINE and COARSE permissions together, and accept either grant so Android 12+ approximate-only permission works.
- Request camera-independent foreground location only; no background permission or background tracking was added.
- Validate coordinates and accuracy before sending authenticated JSON to `PUT /api/location`.
- Provide distinct user messages for permission denial, disabled device location, no GPS fix, and network/update failure.
- Stop the watcher when the app backgrounds and resume only while foregrounded and the user's `gpsSharing` preference remains enabled.
- Stop updates if the location provider reports permission/settings failure and prevent overlapping location-update requests.
- Disabling sharing stops the local watcher, updates the profile preference, and calls authenticated `DELETE /api/location`.

## Privacy and backend contract

The patient sends `{ latitude, longitude, accuracy }` to `PUT /api/location` with a Bearer JWT. Authorized caregiver retrieval uses `GET /api/location/patient/:patientId`; the backend performs caregiver authorization. Patient disable uses `DELETE /api/location`. No schema or backend changes were made. No coordinates were collected or sent during this audit.

## Verification and limits

- TypeScript check: PASS.
- Static route and installed-package API inspection: PASS.
- Production location write/read/disable: NOT TESTED; DNS access to the API was denied in this environment and no patient data was written.
- Physical GPS permission, approximate-only behavior, GPS-off handling, and caregiver access: NOT TESTED; ADB could not start.
