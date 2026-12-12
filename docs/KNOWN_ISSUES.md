# SmritiCare Known Issues & Blockers

1. **Release AAB Signing Credentials:** `bundleRelease` requires a production upload keystore (`MYAPP_UPLOAD_STORE_FILE`, etc.) configured in `~/.gradle/gradle.properties`.
2. **Physical Device Testing:** No physical Android device or emulator was attached during this session; runtime behavior of native modules (voice, GPS, camera, Notifee) is unverified on hardware.
3. **Production API URL:** `SMRITICARE_API_BASE_URL` must be provided in the release build environment for production API calls.
4. **Secure Token Storage:** `src/services/authStorage.ts` currently uses `AsyncStorage`; migrating to `react-native-keychain` (Android Keystore) is recommended before public release.
5. **Legacy Expo Files:** `app.json`, `eas.json`, and `.expo/` remain in the repository root for reference and can be archived if no longer needed.
