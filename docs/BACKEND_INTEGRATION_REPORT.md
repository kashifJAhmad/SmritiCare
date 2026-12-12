# SmritiCare Backend Integration & Authentication Report (Phase 2)

## 1. API Base URL & Connectivity
- **Development (`__DEV__`):** `http://10.0.2.2:5000` (Android emulator), `http://localhost:5000` (iOS/other).
- **Production:** Reads `SMRITICARE_API_BASE_URL` or `EXPO_PUBLIC_API_BASE_URL` and enforces strict `https:` origin validation without crashing at module load time if unset.
- **Request Timeout:** Added `15000ms` `AbortController` timeout in `src/services/auth.ts` (`request()`) to prevent hanging requests on poor mobile networks.

## 2. Authentication Lifecycle
- Consolidated token storage in `src/services/auth.ts` to delegate to `src/services/authStorage.ts` (`saveToken`, `getToken`, `clearAuthSession`).
- **Security Note:** `src/services/authStorage.ts` currently uses `AsyncStorage`. Migrating to Android Keystore-backed `react-native-keychain` is recommended before production release.

## 3. Backend Endpoint Verification (`backend/src/app.ts`)
| Endpoint | Status | Notes |
|---|---|---|
| `/api/health` | Verified in code | Returns `{ success: true, message }` |
| `/api/health/ready` | Verified in code | Checks Prisma DB connectivity |
| `/api/auth` | Verified in code | Patient & caregiver login/signup/profile |
| `/api/caregiver-connections` | Verified in code | Connection codes & caregiver-patient linking |
| `/api/tasks` | Verified in code | Task CRUD |
| `/api/memories` & `/api/memories/upload` | Verified in code | Memory CRUD & S3 upload |
| `/api/games` | Verified in code | Cognitive game results |
| `/api/alerts` | Verified in code | Emergency & caregiver alerts |
| `/api/location` | Verified in code | Patient location updates |
| `/api/emergency-contacts` | Verified in code | Emergency contacts CRUD |
| `/api/sync` | Verified in code | Offline-first sync endpoint |
