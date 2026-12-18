# SmritiCare Physical Android Verification Report

**Status: BLOCKED — no Android device is connected and authorized.**

## Device check

- `adb devices -l` started the ADB server successfully but listed no devices.
- Gallery/Camera crash Logcat, app installation/update, existing local SQLite preservation, notifications, GPS/background service, offline queue, and end-to-end upload behavior were not tested on a phone.
- No application was installed, uninstalled, or cleared.

## Required verification when connected

1. Enable Developer options and USB debugging on the test phone; approve its RSA authorization prompt.
2. Confirm `adb devices -l` lists the device as `device`, not `unauthorized`.
3. Capture Logcat before separately reproducing Gallery and Camera.
4. Install an update APK only after static signature/version checks; use `adb install -r` and do not uninstall or clear data.
5. Verify login, locally cached data, memories, reminders, game scores, camera/gallery selection, upload/retrieval, foreground/background GPS consent behavior, notification delivery, airplane-mode queueing, reconnection sync, and restart recovery.
6. Record device model, Android version, APK SHA-256, exact steps, timestamps, and results. Redact personal data and tokens.

No physical-device success is claimed.
