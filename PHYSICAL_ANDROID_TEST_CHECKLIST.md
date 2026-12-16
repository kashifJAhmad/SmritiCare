# SmritiCare physical Android test checklist

Only mark a case verified after running it on the connected physical phone. An emulator or Android Kotlin compilation does not prove device behavior.

## Before testing

- [ ] Confirm `adb devices -l` shows the phone with state `device`.
- [ ] Install/use a staging build pointing only to the staging backend. Do not test with production accounts or real patient data.
- [ ] Confirm package remains `com.kashif00.SmritiCare`.
- [ ] Use synthetic patient and caregiver accounts with explicit GPS consent.
- [ ] Record Android version, phone model, app version, and test time; redact device serial if reporting.

## Install, sign-in, and connection

- [ ] Install staging build without overwriting existing release APK files in the repository.
- [ ] Patient signs in and session restore works after app relaunch.
- [ ] Caregiver signs in; outgoing pending requests display.
- [ ] Cancel a pending request; UI changes only after server confirms `CANCELLED`.
- [ ] Confirm accepted/rejected requests cannot be cancelled.
- [ ] Verify connection and disconnect changes against staging Web and staging API.

## Background GPS and consent

- [ ] Enable GPS sharing through patient consent controls.
- [ ] Grant foreground location, background “Allow all the time” location, and notification permission when requested.
- [ ] Confirm the ongoing location-sharing notification appears while tracking is active.
- [ ] Turn screen off and leave the app in background; record actual server timestamps and spacing. Five minutes is a target, not a guaranteed interval.
- [ ] Disable GPS sharing in the app; confirm service stops and no later location records are sent.
- [ ] Revoke Android permission while sharing is active; verify the app reports paused/permission required and does not bypass permission.
- [ ] Turn GPS off/on and test temporary network loss/recovery; verify queued records keep original timestamps and stable IDs, then sync once.
- [ ] Reboot with sharing previously enabled; confirm restart occurs only if Android permits it and consent/permissions remain enabled.
- [ ] Test app force-stop separately; do not claim auto-restart after force-stop unless observed on the device/OS.
- [ ] Inspect staging location history and verify duplicate IDs do not create duplicate rows.

## Caregiver data and privacy

- [ ] Web-created staging memory appears on patient Android after refresh/sync.
- [ ] Android-created staging memory appears in Web with correct patient ownership/uploader.
- [ ] Photo/audio upload and signed retrieval work using staging S3 only.
- [ ] Web-created reminder appears on Android; verify local notification schedule and permission-denied behavior.
- [ ] Private observation and its audit are visible only to the authoring caregiver.
- [ ] Caregiver assessment appears in cognitive progress; original game score remains unchanged.
- [ ] GPS history is visible to authorized caregiver only while consent/relationship is active.
- [ ] Disconnect caregiver and verify future server requests are denied. Note that offline devices cannot receive remote revocation until reconnecting.

## Evidence

- [ ] Capture screenshots with account names, patient details, tokens, coordinates, and device serials removed.
- [ ] Save ADB output and staging API/database record evidence with sensitive fields redacted.
- [ ] Record PASS/FAIL/NOT TESTED per case and include Android version/device class.
- [ ] Do not call the stage complete until GPS, permission, lifecycle, sync, and authorization results are recorded.
