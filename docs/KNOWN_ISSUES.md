# SmritiCare Known Issues and Verification Limits

- **Mobile token storage:** `src/services/authStorage.ts` stores session values in AsyncStorage. They are not protected by a dedicated Android Keystore-backed storage library.
- **Staging end-to-end:** The repository contains a staging setup guide and configuration checks, but a separate staging database, API host, and private storage bucket are not configured here. See `STAGING_SETUP_GUIDE.md` before arranging integration tests.
- **Medical upload integration:** Automated upload tests use mocks. They do not prove a live AWS S3 upload or a complete authenticated production upload/retrieval workflow.
- **Release artifacts:** APKs are intentionally excluded from Git. Obtain a signed release binary from the project maintainer and verify its package/version/signature before installation.

The owner reported installing the version 1.5.1 (version code 7) APK on a Vivo device. This report does not establish complete device-side regression coverage for every native feature.
