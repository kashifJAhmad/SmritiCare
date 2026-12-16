# SmritiCare Release Changelog

## 1.3 — 2026-12-16

- Improves offline sync retry behavior with capped exponential backoff and manual retry.
- Reschedules patient reminder notifications from local task data when opening Schedule, including while offline.
- Prevents cached records for another account from being overwritten by matching IDs.
- Rejects cross-account sync updates for server game results, cognitive scores and tasks; routes alert sync through existing authorization checks.
- Carries forward the local SQLite, offline game-score, text-memory, profile, task, alert and cached-read support present in the current working tree.
- Increments Android version code from 3 to 4 and version from 1.2 to 1.3 while preserving package ID and release signing certificate.

### Known limitations

- Photo and voice memory files are not durably queued for offline upload and are not available for offline playback unless already accessible on-device.
- Registration, fresh authentication, AI, remote SOS delivery, live location sharing, cloud backup, and current caregiver/server updates require internet.
- Local database and cached values are not encrypted by this release.
- The backend ownership fix requires a separate EC2 deployment; none was performed as part of APK generation.
- Physical Android install and airplane-mode QA were not performed.
