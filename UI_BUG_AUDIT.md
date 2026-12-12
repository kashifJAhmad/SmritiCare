# SmritiCare UI Bug Audit

Audit date: 2026-12-12

## Scope and evidence

Reviewed the React Native source, navigation screens, Android Gradle configuration, icon package, image picker adapter, auth flow, memory upload flow, and release APK. The request referenced three screenshots, but those image files were not available in the workspace for direct visual inspection. Findings below are based on the reported symptoms and code/package evidence.

## Findings

### Missing and inconsistent icons

- The app already uses `react-native-vector-icons` 10.3 with Material Icons and Ionicons.
- Android did not copy the icon font files into the app assets. Vector icon components could therefore render as missing-glyph squares.
- Home, Games, Schedule, and Memories navigation rendered emoji or Unicode characters as text instead of using the icon library. Emoji availability varies by Android version and font.
- The source-wide mojibake scan found the reported corruption in the Memory and Schedule UI. The remaining emoji characters are intentional matching-game symbols in `MemoryMatchScreen.tsx`.

### Font configuration

- No app-specific font assets are bundled. Profile styles already use Android's platform sans-serif font.
- Caregiver notes referenced Plus Jakarta Sans and Atkinson Hyperlegible Next without bundled font assets. These references were replaced with Android's system sans-serif and leave the iOS native default in place.

### Navigation, safe areas, and spacing

- Patient Home, Games, Schedule, and Memories had separate bottom-navigation implementations, different icon treatment, and inconsistent footer sizing.
- Their safe-area handling and content clearance differed. Floating Quick Assist offsets also varied, creating a risk of covering content or sitting on the navigation bar.
- The patient screens now share one accessible bottom-navigation component, common bottom clearance, consistent floating-button offset, and safe-area-context handling.

### Memory form and media upload

- The image-picker compatibility adapter returned only a URI, discarding the selected asset MIME type and filename.
- Memory photo upload used a JPEG MIME type regardless of the selected image. That could mismatch PNG or WEBP data and cause the backend's existing media type validation to reject it.
- Memory type controls were arranged vertically on the small-screen layout, and the form did not preserve taps while the keyboard was open.
- Voice memory uses `audio/mp4` and `.m4a`, which are allowed by the existing backend upload route. The route was inspected but no production upload was attempted.

### Authentication submission

- The patient login and signup handlers relied on React loading state alone to prevent repeated taps. A ref lock now blocks duplicate requests before state updates settle.
- Source inspection shows the patient UI calls the existing `/api/auth/login` and `/api/auth/signup` contracts. Runtime authentication was not exercised in this environment.

## Verification limits

- ADB could not start its server, so no physical-device UI run or screenshot capture was possible.
- The referenced screenshots were unavailable for direct comparison.
- No production account, database record, memory, or S3 object was created or modified.
