# Mobile Device QA Report

## Device availability

Physical-device verification was not possible from this workspace. `adb devices` reported that the ADB daemon could not start. The standalone release APK did build; `apksigner verify` passed, the embedded JavaScript bundle and production API URL were found, and the package ID is `com.kashif00.SmritiCare`. This does not prove compatibility with the signing certificate on the user's installed release, because that device/APK was unavailable for comparison.

## Device checklist

| Test | Status |
|---|---|
| Patient registration and login | NOT PERFORMED on device; earlier API results are user-reported |
| Session restore after app restart | NOT PERFORMED |
| Logout and login again | NOT PERFORMED |
| Profile photo from gallery | NOT PERFORMED |
| Profile photo from camera | NOT PERFORMED |
| Profile image remains after restart | NOT PERFORMED |
| Notification permission prompt | NOT PERFORMED |
| Exact alarm settings and scheduled delivery | NOT PERFORMED |
| Reminder creation, completion, edit, and deletion | NOT PERFORMED |
| Reminder persistence after app restart | NOT PERFORMED |
| Location permission, approximate-only, GPS disabled | NOT PERFORMED |
| Consent-based location enable/disable | NOT PERFORMED |
| Caregiver-only location retrieval | NOT PERFORMED |
| Text/photo/voice memory create and retrieval | NOT PERFORMED against production |
| Task create/completion | NOT PERFORMED against production |
| Caregiver connection | NOT PERFORMED against production |
| Emergency contacts and SOS delivery | NOT PERFORMED; no SOS delivery route was found |
| Offline push/pull and retry | NOT PERFORMED against production |

## How to complete device QA

1. Configure the existing release signing properties locally without sharing them in chat, then build/install the signed APK.
2. Use a non-production test account if available. Avoid creating or changing real patient data.
3. Test gallery and camera, then verify the image URL after relaunch.
4. Deny and grant notification permission; separately test exact-alarm access and notification-channel blocking.
5. Create a future reminder, wait for delivery, complete/edit/delete it, then restart the app and inspect the schedule.
6. Test approximate and precise location, turn device Location off, disable sharing, and verify the caregiver can no longer retrieve current location.
7. Exercise memories, tasks, connection, emergency contacts, and offline synchronization, recording HTTP result and visible app state without capturing credentials or sensitive coordinates.
